import 'server-only';
import { sql, nextSeqId, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, notFound, serverError, type ApiResult } from '../http';
import { nowLocal } from '../time';
import {
  loadAttExceptions,
  selectUsers,
  userEntityJson,
  type UserRow
} from './user-model';
import { loadCurrentUser } from './user-service';
import { ownsUserId } from './current-company';
import { fcm } from './firebase-messaging';
import * as webPush from './web-push-service';
import type {
  WebPushNotificationRequest,
  WebPushSubscriptionRequest
} from './web-push-service';

/**
 * Port of notification/service/NotificationService: in-app notifications (user_notification +
 * user_notification_receivers), FCM pushes to phones (device_tokens) and browser pushes.
 *
 * Methods that returned an ApiResponse return an ApiResult: answer with envelope(result) from
 * lib/server/http (NotificationController returned them with HTTP 200 even when status is false).
 */

// ------------------------------------------------------------------ writing notifications

export interface NewReceiver {
  receiverId: number;
  status?: string | null;
  isRead?: boolean;
}

/** A notification to save (UserNotification). title, content, type, status and senderId are required. */
export interface NewNotification {
  /** set to update an existing notification instead of inserting */
  notificationId?: number | null;
  title: string;
  content: string;
  type: string;
  status: string;
  senderId: number;
  requestId?: number | null;
  duration?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  /** defaults to now (app zone) */
  createdDate?: string | null;
  /** receiver rows to add (cascade, like UserNotification.receivers) */
  receivers?: NewReceiver[];
}

export interface SavedNotification {
  notificationId: number;
  title: string;
  content: string;
  type: string;
  status: string;
  createdDate: string;
  requestId: number | null;
  senderId: number;
  duration: string | null;
  startDate: string | null;
  endDate: string | null;
}

const NOTIFICATION_COLS = (db: Db) =>
  db`notification_id, title, content, type, status, created_date, request_id, sender_id, duration, start_date, end_date`;

/**
 * savedUserNotification: inserts (or, with notificationId, updates) a notification and adds the given
 * receivers. Run it inside your transaction (`db`); push afterwards with pushToUsers().
 */
export async function savedUserNotification(
  n: NewNotification,
  db: Db = sql
): Promise<SavedNotification> {
  let saved: SavedNotification;
  if (n.notificationId != null) {
    const [r] = await db`
      update user_notification set title = ${n.title}, content = ${
        n.content
      }, type = ${n.type}, status = ${n.status},
        request_id = ${n.requestId ?? null}, sender_id = ${
          n.senderId
        }, duration = ${n.duration ?? null},
        start_date = ${n.startDate ?? null}, end_date = ${n.endDate ?? null}
      where notification_id = ${n.notificationId} returning ${NOTIFICATION_COLS(
        db
      )}`;
    if (!r) throw notFound('Notification not found');
    saved = r as unknown as SavedNotification;
  } else {
    const id = await nextSeqId('user_notification_seq', db);
    const [r] = await db`
      insert into user_notification (notification_id, title, content, type, status, created_date, request_id, sender_id,
        duration, start_date, end_date)
      values (${id}, ${n.title}, ${n.content}, ${n.type}, ${n.status}, ${
        n.createdDate ?? nowLocal()
      }, ${n.requestId ?? null},
        ${n.senderId}, ${n.duration ?? null}, ${n.startDate ?? null}, ${
          n.endDate ?? null
        })
      returning ${NOTIFICATION_COLS(db)}`;
    saved = r as unknown as SavedNotification;
  }
  if (n.receivers?.length)
    await addNotificationReceivers(saved.notificationId, n.receivers, db);
  return saved;
}

/** Adds receiver rows to a notification (is_read false unless given). */
export async function addNotificationReceivers(
  notificationId: number,
  receivers: NewReceiver[],
  db: Db = sql
): Promise<void> {
  const now = nowLocal();
  for (const r of receivers) {
    await db`
      insert into user_notification_receivers (notification_id, receiver_id, status, is_read, created_date)
      values (${notificationId}, ${r.receiverId}, ${r.status ?? null}, ${
        r.isRead ?? false
      }, ${now})`;
  }
}

/** Sets the status of every receiver row of a notification (e.g. when a request is decided). */
export async function setReceiverStatus(
  notificationId: number,
  status: string,
  db: Db = sql
): Promise<void> {
  await db`update user_notification_receivers set status = ${status}, updated_date = ${nowLocal()} where notification_id = ${notificationId}`;
}

/** FCM tokens of these users (device_tokens), nulls and blanks left out. */
export async function deviceTokensOf(
  userIds: number[],
  db: Db = sql
): Promise<string[]> {
  if (userIds.length === 0) return [];
  const rows =
    await db`select device_token from device_tokens where user_id in ${db(
      userIds
    )} and device_token is not null`;
  return rows.map((r) => r.deviceToken as string);
}

/** Unread / read counts of the leave & overtime decisions a user received (the /my_request badge). */
export async function countUnread(
  userId: number,
  db: Db = sql
): Promise<number> {
  const [r] = await db`
    select count(r.id)::int as n from user_notification n join user_notification_receivers r on n.notification_id = r.notification_id
    where r.receiver_id = ${userId} and n.status in ('ACCEPTED', 'REJECTED') and n.type in ${db(
      DECISION_TYPES
    )}
      and (r.is_read = false or r.is_read is null)`;
  return r.n;
}

export async function countRead(userId: number, db: Db = sql): Promise<number> {
  const [r] = await db`
    select count(r.id)::int as n from user_notification n join user_notification_receivers r on n.notification_id = r.notification_id
    where r.receiver_id = ${userId} and n.status in ('ACCEPTED', 'REJECTED') and n.type in ${db(
      DECISION_TYPES
    )}
      and r.is_read = true`;
  return r.n;
}

const DECISION_TYPES = [
  'ANNUAL_LEAVE',
  'SICK_LEAVE',
  'MATERNITY_LEAVE',
  'WORK_RELATED_LEAVE',
  'SPECIAL_LEAVE',
  'WEEK_DAY',
  'WEEKEND',
  'HOLIDAY'
];

// ------------------------------------------------------------------ pushing

export interface NotificationRequest {
  title?: string | null;
  body?: string | null;
  image?: string | null;
  token: string[] | null;
}

function maskToken(t: string | null): string {
  if (t == null || t.length <= 10) return '***';
  return t.substring(0, 6) + '...' + t.substring(t.length - 4);
}

function extractErrorMessage(e: unknown): string {
  if (e == null) return 'Unknown error';
  const message = (e as Error).message;
  if (!message) return (e as Error)?.constructor?.name ?? 'Error';
  if (message.includes('error')) {
    const i = message.indexOf('"message":');
    if (i > 0) {
      const start = message.indexOf('"', i + 10) + 1;
      const end = message.indexOf('"', start);
      if (end > start) return message.substring(start, end);
    }
  }
  if (message.includes('not a valid FCM registration token'))
    return 'Invalid FCM registration token';
  if (message.includes('INVALID_ARGUMENT')) return 'Invalid argument provided';
  if (message.length > 200) return message.substring(0, 200) + '...';
  return message;
}

/**
 * pushNotification: FCM multicast to device tokens. 400 when no usable token; 500 "Failed to send
 * notification: ..." when FCM refuses the call (or is not configured). Returns the per-token summary.
 */
export async function pushNotification(
  request: NotificationRequest
): Promise<ApiResult> {
  if (!request || !request.token || request.token.length === 0) {
    throw badRequest('Token list cannot be null or empty');
  }
  const valid = request.token.filter(
    (t) => t != null && t.trim() !== '' && t !== 'string'
  );
  if (valid.length === 0) {
    throw badRequest(
      'No valid FCM tokens provided. Tokens must be non-empty and not placeholder values.'
    );
  }
  const messaging = fcm();
  if (!messaging)
    throw serverError(
      'Failed to send notification: Firebase is not configured'
    );
  const notification: { title: string; body?: string; imageUrl?: string } = {
    title:
      request.title != null && request.title.trim() !== ''
        ? request.title
        : 'E-HRMS'
  };
  if (request.body != null) notification.body = request.body;
  if (request.image != null && request.image.trim() !== '')
    notification.imageUrl = request.image;
  let result;
  try {
    result = await messaging.sendEachForMulticast({
      tokens: valid,
      notification,
      apns: { payload: { aps: { sound: 'default' } } },
      android: { notification: { sound: 'default' } }
    });
  } catch (e) {
    throw serverError('Failed to send notification: ' + extractErrorMessage(e));
  }
  const responses: Record<string, unknown>[] = [];
  const invalidTokens: string[] = [];
  const failedTokens: string[] = [];
  result.responses.forEach((r, i) => {
    const token = valid[i];
    if (r.success) {
      responses.push({
        token: maskToken(token),
        status: 'success',
        messageId: r.messageId
      });
    } else {
      const one: Record<string, unknown> = {
        token: maskToken(token),
        status: 'failed'
      };
      if (r.error) {
        const msg = extractErrorMessage(r.error);
        one.error = msg;
        if (
          msg.includes('not a valid FCM registration token') ||
          msg.includes('INVALID_ARGUMENT')
        )
          invalidTokens.push(maskToken(token));
        else failedTokens.push(maskToken(token));
      }
      responses.push(one);
    }
  });
  const { successCount, failureCount } = result;
  const invalidNote =
    invalidTokens.length === 0
      ? ''
      : invalidTokens.length + ' invalid token(s).';
  const message =
    failureCount === 0
      ? `Notification sent successfully to ${successCount} device(s).`
      : successCount === 0
      ? 'Failed to send notification to all devices. ' + invalidNote
      : `Notification sent to ${successCount} device(s). ${failureCount} device(s) failed. ` +
        invalidNote;
  const payload: Record<string, unknown> = {
    successCount,
    failureCount,
    totalTokens: valid.length,
    responses
  };
  if (invalidTokens.length) payload.invalidTokens = invalidTokens;
  if (failedTokens.length) payload.failedTokens = failedTokens;
  return { status: successCount > 0, statusCode: 200, message, payload };
}

/**
 * The usual "tell these people" side effect: FCM to their phones and a browser push. Awaited, never
 * throws (each failure is logged), so call it after your transaction committed.
 */
export async function pushToUsers(
  userIds: number[],
  msg: {
    title: string;
    body: string;
    image?: string | null;
    url?: string | null;
  }
): Promise<void> {
  if (userIds.length === 0) return;
  await Promise.all([
    (async () => {
      try {
        const tokens = await deviceTokensOf(userIds);
        if (tokens.length)
          await pushNotification({
            title: msg.title,
            body: msg.body,
            image: msg.image ?? null,
            token: tokens
          });
      } catch (e) {
        console.warn(
          '[push] Firebase push notification failed:',
          (e as Error)?.message
        );
      }
    })(),
    (async () => {
      try {
        await webPush.sendNotificationToUsers(userIds, {
          title: msg.title,
          body: msg.body,
          image: msg.image ?? null,
          url: msg.url ?? null
        });
      } catch (e) {
        console.warn(
          '[push] Web push notification failed:',
          (e as Error)?.message
        );
      }
    })()
  ]);
}

// ------------------------------------------------------------------ JSON shapes

interface NotificationRow extends SavedNotification {}

const simpleUser = (u: {
  id: number;
  name: string | null;
  fullName: string | null;
  profilePhoto: string | null;
  email: string | null;
  position: string | null;
}) => ({
  id: u.id,
  name: u.name,
  fullName: u.fullName,
  profilePhoto: u.profilePhoto,
  email: u.email,
  position: u.position
});

/** NotificationResponseDto / NotificationReceiverResponseDto.NotificationDto */
function notificationDto(
  n: NotificationRow,
  sender: ReturnType<typeof simpleUser>,
  isRead: boolean | null
) {
  return {
    notificationId: n.notificationId,
    title: n.title,
    content: n.content,
    type: n.type,
    status: n.status,
    createdDate: n.createdDate,
    requestId: n.requestId,
    sender,
    duration: n.duration,
    startDate: n.startDate,
    endDate: n.endDate,
    isRead
  };
}

async function usersById(
  ids: number[],
  db: Db = sql
): Promise<Map<number, UserRow>> {
  const uniq = [...new Set(ids.filter((x) => x != null))];
  if (uniq.length === 0) return new Map();
  const rows = await selectUsers(db`u.id in ${db(uniq)}`, undefined, db);
  return new Map(rows.map((u) => [u.id, u]));
}

/** UserNotification entity JSON (sender = the full User entity, isRead transient). */
function notificationEntityJson(
  n: NotificationRow,
  sender: unknown,
  isRead: boolean | null
) {
  return {
    notificationId: n.notificationId,
    title: n.title,
    content: n.content,
    type: n.type,
    status: n.status,
    createdDate: n.createdDate,
    requestId: n.requestId,
    sender,
    duration: n.duration,
    startDate: n.startDate,
    endDate: n.endDate,
    isRead
  };
}

/** UserNotificationReceiver entity JSON for receiver rows (nested notification + users as entities). */
async function receiverEntitiesJson(receiverIds: number[]) {
  if (receiverIds.length === 0) return [];
  const rows = await sql`
    select r.id, r.receiver_id, r.status as r_status, r.is_read, r.created_date as r_created, r.updated_date as r_updated,
           ${NOTIFICATION_COLS(sql)}
    from user_notification_receivers r join user_notification n on n.notification_id = r.notification_id
    where r.id in ${sql(receiverIds)} order by r.id`;
  const users = await usersById(
    rows.flatMap((r) => [r.receiverId, r.senderId])
  );
  const att = await loadAttExceptions([...users.keys()]);
  const entity = (id: number) =>
    users.has(id) ? userEntityJson(users.get(id)!, att.get(id) ?? []) : null;
  return rows.map((r) => ({
    id: r.id,
    notification: notificationEntityJson(
      r as unknown as NotificationRow,
      entity(r.senderId),
      null
    ),
    receiver: entity(r.receiverId),
    status: r.rStatus,
    isRead: r.isRead,
    createdDate: r.rCreated,
    updatedDate: r.rUpdated
  }));
}

// ------------------------------------------------------------------ reading (NotificationController)

/** getAllNotifications: every notification the signed-in user received (entity JSON; not routed in Spring). */
export async function getAllNotifications(p: Principal): Promise<ApiResult> {
  const me = await loadCurrentUser(p);
  const rows = await sql`
    select ${NOTIFICATION_COLS(sql)} from user_notification n
    join user_notification_receivers r on n.notification_id = r.notification_id
    where r.receiver_id = ${me.id} order by n.created_date desc`;
  if (rows.length === 0)
    return {
      status: false,
      statusCode: 500,
      message: 'No notifications found',
      payload: []
    };
  const ids = [...new Set(rows.map((r) => r.notificationId as number))];
  const recs = await sql`
    select notification_id, receiver_id, status, is_read from user_notification_receivers
    where notification_id in ${sql(ids)} order by id`;
  const byN = new Map<number, typeof recs>();
  for (const r of recs) {
    const l = byN.get(r.notificationId) ?? ([] as unknown as typeof recs);
    l.push(r);
    byN.set(r.notificationId, l);
  }
  const users = await usersById(rows.map((r) => r.senderId));
  const att = await loadAttExceptions([...users.keys()]);
  const out = rows.map((row) => {
    const n = { ...(row as unknown as NotificationRow) };
    const list = byN.get(n.notificationId) ?? [];
    const mine = list.find((r) => r.receiverId === me.id);
    const isRead = mine ? mine.isRead : null;
    if (list.length === 1) n.status = list[0].status;
    if (list.length > 1) {
      if (
        !['PENDING', 'ACCEPTED', 'REJECTED', 'REQUEST', 'CANCELLED'].includes(
          list[0].status
        )
      ) {
        throw badRequest(
          'No enum constant com.lsb.hrms.leave.model.LeaveStatus.' +
            list[0].status
        );
      }
      // Java compared a String with an enum (never equal): several receivers always show PENDING.
      n.status = 'PENDING';
    }
    const s = users.get(n.senderId);
    return notificationEntityJson(
      n,
      s ? userEntityJson(s, att.get(s.id) ?? []) : null,
      isRead
    );
  });
  return { status: true, statusCode: 200, message: 'success', payload: out };
}

/** getNotificationsByDepartment: pending leave requests sent by people of the user's department. */
export async function getNotificationsByDepartment(
  p: Principal,
  page: number,
  size: number
): Promise<ApiResult> {
  const me = await loadCurrentUser(p);
  if (!me.department) throw serverError();
  const deptName = me.department.name;
  const names = ['ios', 'android'].includes(deptName.toLowerCase())
    ? ['iOS', 'Android']
    : [deptName];
  const rows = await sql`
    select ${NOTIFICATION_COLS(sql)} from user_notification n
    join users s on s.id = n.sender_id join department sd on sd.id = s.department_id
    where sd.name in ${sql(names)} and s.organization_id = ${
      me.organizationId
    } and s.id <> ${me.id} and n.status = 'REQUEST'`;
  if (rows.length === 0) {
    return {
      status: false,
      statusCode: 500,
      message: "No 'Leave' notifications found for the department(s)",
      payload: []
    };
  }
  // Leave requests are form_request rows (form_kind LEAVE); request_id holds the form_request id.
  const reqIds = [
    ...new Set(rows.map((r) => r.requestId).filter((x) => x != null))
  ] as number[];
  const leaves = reqIds.length
    ? await sql`
        select id, user_id from form_request
        where id in ${sql(reqIds)} and org_id = ${
          me.organizationId
        } and form_kind = 'LEAVE'`
    : [];
  const leaveUser = new Map<number, number>(
    leaves.map((r: any) => [r.id, r.userId])
  );
  const kept = (rows as unknown as NotificationRow[])
    .filter((n) => n.title !== 'Your Overtime')
    .filter(
      (n) => n.requestId != null && leaveUser.get(n.requestId) === n.senderId
    )
    .sort((a, b) =>
      a.createdDate < b.createdDate ? 1 : a.createdDate > b.createdDate ? -1 : 0
    );
  const reads = kept.length
    ? await sql`
        select notification_id, is_read from user_notification_receivers
        where receiver_id = ${me.id} and notification_id in ${sql(
          kept.map((n) => n.notificationId)
        )} order by id`
    : [];
  const readOf = new Map<number, boolean>();
  for (const r of reads)
    if (!readOf.has(r.notificationId)) readOf.set(r.notificationId, r.isRead);
  const senders = await usersById(kept.map((n) => n.senderId));
  const all = kept.map((n) =>
    notificationDto(
      n,
      simpleUser(senders.get(n.senderId)!),
      readOf.get(n.notificationId) ?? false
    )
  );
  const start = page * size;
  const paged =
    start >= all.length
      ? []
      : all.slice(start, Math.min(start + size, all.length));
  return { status: true, statusCode: 200, message: 'success', payload: paged };
}

/**
 * One notification, for its sender or a receiver only (404 "Notification not found" otherwise).
 * Returned raw (no envelope) by the controller: NotificationDetailDto.
 */
export async function getNotificationById(
  p: Principal,
  notificationId: number
) {
  const me = await loadCurrentUser(p);
  const [n] = await sql`
    select n.notification_id, n.title, n.content, n.type, n.status, n.created_date, n.request_id, n.duration,
           n.start_date, n.end_date, s.id as sender_id, s.full_name as sender_full_name, s.name as sender_name
    from user_notification n join users s on s.id = n.sender_id
    where n.notification_id = ${notificationId} and s.organization_id = ${p.orgId}
      and (s.id = ${me.id} or exists (select 1 from user_notification_receivers r
                                     where r.notification_id = n.notification_id and r.receiver_id = ${me.id}))`;
  if (!n) throw notFound('Notification not found');
  return {
    notificationId: n.notificationId,
    title: n.title,
    content: n.content,
    type: n.type,
    status: n.status,
    createdDate: n.createdDate,
    requestId: n.requestId,
    duration: n.duration,
    startDate: n.startDate,
    endDate: n.endDate,
    senderId: n.senderId,
    senderName: n.senderFullName != null ? n.senderFullName : n.senderName
  };
}

/** markAllNotificationRead: payload = the receiver rows that were unread (entity JSON). */
export async function markAllNotificationRead(
  p: Principal
): Promise<ApiResult> {
  const me = await loadCurrentUser(p);
  const [{ n: total }] =
    await sql`select count(*)::int as n from user_notification_receivers where receiver_id = ${me.id}`;
  if (total === 0) {
    return {
      status: true,
      statusCode: 200,
      message: 'No notifications found for user ID: ' + me.id,
      payload: []
    };
  }
  const updated = await sql`
    update user_notification_receivers set is_read = true, updated_date = ${nowLocal()}
    where receiver_id = ${me.id} and is_read is not true returning id`;
  const payload = await receiverEntitiesJson(updated.map((r) => r.id));
  return {
    status: true,
    statusCode: 200,
    message: `All notifications marked as read for user ID: ${me.id} (${payload.length} updated)`,
    payload
  };
}

/** readNotificationById: marks the signed-in user's receiver rows of one notification read. */
export async function readNotificationById(
  p: Principal,
  notificationId: number
): Promise<ApiResult> {
  const me = await loadCurrentUser(p);
  const updated = await sql`
    update user_notification_receivers set is_read = true, updated_date = ${nowLocal()}
    where notification_id = ${notificationId} and receiver_id = ${
      me.id
    } returning id`;
  if (updated.length === 0)
    return {
      status: false,
      statusCode: 500,
      message: 'Notification not found.',
      payload: null
    };
  return {
    status: true,
    statusCode: 200,
    message: 'Notification updated successfully.',
    payload: await receiverEntitiesJson(updated.map((r) => r.id))
  };
}

async function receiverDtos(rows: any[]) {
  const users = await usersById(
    rows.flatMap((r) => [r.senderId, r.receiverId])
  );
  return rows.map((r) => {
    const sender = users.get(r.senderId)!;
    const receiver = users.get(r.receiverId)!;
    return {
      id: r.id,
      notification: notificationDto(
        r as NotificationRow,
        simpleUser(sender),
        null
      ),
      receiver: simpleUser(receiver),
      status: r.rStatus,
      isRead: r.isRead,
      createdDate: r.rCreated,
      updatedDate: r.rUpdated
    };
  });
}

const RECEIVER_SELECT = (db: Db) => db`
  r.id, r.receiver_id, r.status as r_status, r.is_read, r.created_date as r_created, r.updated_date as r_updated,
  n.notification_id, n.title, n.content, n.type, n.status, n.created_date, n.request_id, n.sender_id, n.duration,
  n.start_date, n.end_date`;

/** getNotificationMyRequest: decisions on the user's leave/overtime, newest first, paged. */
export async function getNotificationMyRequest(
  p: Principal,
  page: number,
  size: number
): Promise<ApiResult> {
  const me = await loadCurrentUser(p);
  const rows = await sql`
    select ${RECEIVER_SELECT(sql)} from user_notification n
    join user_notification_receivers r on n.notification_id = r.notification_id
    where r.receiver_id = ${
      me.id
    } and n.status in ('ACCEPTED', 'REJECTED') and n.type in ${sql(
      DECISION_TYPES
    )}
    order by n.created_date desc limit ${size} offset ${page * size}`;
  if (rows.length === 0) {
    return {
      status: false,
      statusCode: 404,
      message: 'Notification not found.',
      payload: { readCount: 0, unreadCount: 0, items: [] }
    };
  }
  const [readCount, unreadCount] = await Promise.all([
    countRead(me.id),
    countUnread(me.id)
  ]);
  return {
    status: true,
    statusCode: 200,
    message: 'Notification get successfully.',
    payload: {
      readCount,
      unreadCount,
      items: await receiverDtos(rows as any[])
    }
  };
}

/**
 * getAllNotificationsForUser: requests to approve (REQUEST) and decisions (ACCEPTED / REJECTED /
 * CANCELLED) on leave/overtime, plus check-in reminders (type REMINDER_*), one row per notification.
 */
export async function getAllNotificationsForUser(
  p: Principal,
  page: number,
  size: number,
  sortDirection: string | null
): Promise<ApiResult> {
  const me = await loadCurrentUser(p);
  const rows = (await sql`
    select ${RECEIVER_SELECT(sql)} from user_notification_receivers r
    join user_notification n on n.notification_id = r.notification_id
    where r.receiver_id = ${me.id}
      and (n.type like 'REMINDER\\_%' or (n.status in ('REQUEST', 'ACCEPTED', 'REJECTED', 'CANCELLED') and n.type in ${sql(
        DECISION_TYPES
      )}))
    order by r.id`) as any[];
  const unique = new Map<number, any>();
  for (const r of rows)
    if (!unique.has(r.notificationId)) unique.set(r.notificationId, r);
  const list = [...unique.values()];
  const asc = (sortDirection ?? '').toUpperCase() === 'ASC';
  list.sort((a, b) => {
    const c =
      a.createdDate < b.createdDate
        ? -1
        : a.createdDate > b.createdDate
        ? 1
        : 0;
    return asc ? c : -c;
  });
  const start = page * size;
  const paged =
    start < list.length
      ? list.slice(start, Math.min(start + size, list.length))
      : [];
  if (paged.length === 0) {
    return {
      status: false,
      statusCode: 404,
      message: 'Notification not found.',
      payload: { readCount: 0, unreadCount: 0, items: [] }
    };
  }
  const readCount = list.filter((r) => r.isRead === true).length;
  return {
    status: true,
    statusCode: 200,
    message: 'Notification get successfully.',
    payload: {
      readCount,
      unreadCount: list.length - readCount,
      items: await receiverDtos(paged)
    }
  };
}

// ------------------------------------------------------------------ web push (NotificationController)

export async function registerWebPushSubscription(
  p: Principal,
  request: WebPushSubscriptionRequest
): Promise<ApiResult> {
  try {
    const me = await loadCurrentUser(p);
    const subscription = await webPush.subscribe(me.id, request);
    return {
      status: true,
      statusCode: 200,
      message: 'Web push subscription registered successfully.',
      payload: subscription
    };
  } catch (e) {
    throw serverError(
      'Failed to register web push subscription: ' +
        ((e as Error)?.message ?? e)
    );
  }
}

/** Only a subscription of an employee of the signed-in user's company may be removed (404 otherwise). */
export async function unregisterWebPushSubscription(
  p: Principal,
  endpoint: string
): Promise<ApiResult> {
  const existing = await webPush.findByEndpoint(endpoint);
  if (existing && !(await ownsUserId(p, existing.userId)))
    throw notFound('Not found.');
  try {
    await webPush.unsubscribe(endpoint);
    return {
      status: true,
      statusCode: 200,
      message: 'Web push subscription unregistered successfully.',
      payload: null
    };
  } catch (e) {
    throw serverError(
      'Failed to unregister web push subscription: ' +
        ((e as Error)?.message ?? e)
    );
  }
}

/** Browser push to the given users only (an empty list sends nothing). */
export async function sendWebPushNotification(
  request: WebPushNotificationRequest
): Promise<ApiResult> {
  try {
    if (request.userIds && request.userIds.length > 0) {
      await webPush.sendNotificationToUsers(request.userIds, request);
    } else {
      console.info('[web-push] skipped: no recipients given.');
    }
    return {
      status: true,
      statusCode: 200,
      message: 'Web push notification sent successfully.',
      payload: null
    };
  } catch (e) {
    throw serverError(
      'Failed to send web push notification: ' + ((e as Error)?.message ?? e)
    );
  }
}

export async function getWebPushPublicKey(): Promise<ApiResult> {
  return {
    status: true,
    statusCode: 200,
    message: 'Public key retrieved successfully.',
    payload: { publicKey: String(webPush.getPublicKey()) }
  };
}
