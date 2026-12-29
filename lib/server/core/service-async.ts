import 'server-only';
import { sql, type Db } from '../db';
import { sendEmail } from './email-service';
import {
  pushNotification,
  savedUserNotification,
  deviceTokensOf
} from './notification-service';

/**
 * Port of common/async/ServiceAsync. Vercel has no background thread pool and freezes the function
 * once the response is sent, so the @Async methods are awaited calls that catch and log every error:
 * a failed push or email never fails the request. Call them after your transaction has committed.
 */

/** Runs fn, logs and swallows any error. Returns fn's result or undefined. */
export async function runSafely<T>(
  label: string,
  fn: () => Promise<T>
): Promise<T | undefined> {
  try {
    return await fn();
  } catch (e) {
    console.warn(`[async] ${label} failed: ${(e as Error)?.message ?? e}`);
    return undefined;
  }
}

/** Runs several side effects in parallel, each with runSafely. */
export async function runAllSafely(
  tasks: Record<string, () => Promise<unknown>>
): Promise<void> {
  await Promise.all(
    Object.entries(tasks).map(([label, fn]) => runSafely(label, fn))
  );
}

/** "05 Jan 2026" (DateTimeFormatter "dd MMM yyyy", English). */
export function formatDdMmmYyyy(isoDate: string): string {
  const m = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec'
  ];
  return `${isoDate.slice(8, 10)} ${
    m[Number(isoDate.slice(5, 7)) - 1]
  } ${isoDate.slice(0, 4)}`;
}

/**
 * Old request statuses as notifications store them (LeaveStatus names; the notification lists filter on
 * ACCEPTED / REJECTED / REQUEST / CANCELLED, so the stored values stay the same).
 */
export function notificationStatusOf(status: string): string {
  switch (status) {
    case 'APPROVED':
      return 'ACCEPTED';
    case 'REJECTED':
      return 'REJECTED';
    case 'CANCELLED':
      return 'CANCELLED';
    case 'IN_APPROVAL':
      return 'PENDING';
    default:
      return 'REQUEST';
  }
}

/** A LEAVE / OVERTIME form_request with what the decision messages need. */
interface DecidedRequest {
  id: number;
  formKind: string;
  status: string;
  userId: number;
  email: string | null;
  fullName: string | null;
  leaveTypeId: string | null;
  leaveTypeName: string | null;
  startDate: string | null;
  endDate: string | null;
  days: number | null;
  startTime: string | null;
  endTime: string | null;
  minutes: number | null;
  overtimeType: string | null;
  submittedAt: string;
  reason: string | null;
}

async function loadDecided(
  orgId: string,
  requestIds: number[],
  db: Db
): Promise<DecidedRequest[]> {
  if (requestIds.length === 0) return [];
  const rows = await db`
    select r.id, r.form_kind, r.status, r.user_id, u.email, u.full_name, r.leave_type_id, lt.name as leave_type_name,
           r.start_date, r.end_date, r.days, r.start_time, r.end_time, r.minutes, r.overtime_type, r.submitted_at,
           r.values_json::json ->> 'reason' as reason
    from form_request r join users u on u.id = r.user_id
    left join leave_type lt on lt.id = r.leave_type_id
    where r.org_id = ${orgId} and r.id in ${db(
      requestIds
    )} and r.form_kind in ('LEAVE', 'OVERTIME')
    order by r.id`;
  return rows as unknown as DecidedRequest[];
}

/** Overtime duration in decimal hours (the old overtime.duration text). */
const hoursOf = (minutes: number | null) =>
  minutes == null ? null : String(Math.round((minutes / 60) * 100) / 100);

/**
 * sendBulkLeaveApprovalEmailAsync, on the unified requests: tells each sender of these LEAVE / OVERTIME
 * form_requests (of company `orgId`) that it was decided (plain text, Java wording). Call it after the final
 * decision has committed; never throws.
 */
export async function sendBulkLeaveApprovalEmailAsync(
  orgId: string,
  requestIds: number[],
  db: Db = sql
) {
  const items = await runSafely('load decided requests', () =>
    loadDecided(orgId, requestIds, db)
  );
  for (const r of items ?? []) {
    await runSafely(`approval email for request ${r.id}`, async () => {
      const status = notificationStatusOf(r.status);
      const details =
        r.formKind === 'LEAVE'
          ? `Start Time: ${r.startDate}\nEnd Time: ${r.endDate}\n\nType: ${r.leaveTypeId}\n\nReason: ${r.reason}`
          : `Start Time: ${r.startTime}\nEnd Time: ${r.endTime}\n\nType: ${r.overtimeType}\n\nReason: ${r.reason}`;
      await sendEmail(
        r.email,
        'Leave Request ' + status,
        `Dear ${r.fullName},\n\nYour request has been ${status}.\nDetails:\n${details}\n\nBest Regards,\nKosign`
      );
    });
  }
}

/**
 * sendBulkNotificationAsync, on the unified requests: saves a notification per LEAVE / OVERTIME form_request
 * (request_id = the form_request id, receiver = its sender, type/title/content as Java built them) and pushes
 * it to the sender's phones. Call it after the decision has committed; never throws.
 */
export async function sendBulkNotificationAsync(
  orgId: string,
  requestIds: number[],
  sender: { id: number; profilePhoto: string | null },
  db: Db = sql
) {
  const items = await runSafely('load decided requests', () =>
    loadDecided(orgId, requestIds, db)
  );
  for (const r of items ?? []) {
    await runSafely(`notification for request ${r.id}`, async () => {
      const status = notificationStatusOf(r.status);
      const n =
        r.formKind === 'LEAVE'
          ? {
              type: r.leaveTypeName ?? r.leaveTypeId ?? 'LEAVE',
              title: r.leaveTypeName ?? r.leaveTypeId ?? 'Leave',
              duration: r.days == null ? null : String(r.days),
              startDate: r.startDate,
              endDate: r.endDate,
              content:
                `Request leave for ${r.days} days off on ${
                  r.startDate ? formatDdMmmYyyy(r.startDate) : ''
                } - ` +
                `${r.endDate ? formatDdMmmYyyy(r.endDate) : ''}\nReason: ${
                  r.reason
                }`
            }
          : {
              type: r.overtimeType ?? 'WEEK_DAY',
              title: 'Your Overtime',
              duration: hoursOf(r.minutes),
              startDate: r.submittedAt.substring(0, 10),
              endDate: r.startDate,
              content: `Your request overtime for ${hoursOf(
                r.minutes
              )} hours on ${formatDdMmmYyyy(
                r.submittedAt.substring(0, 10)
              )}.\nReason is ${r.reason}`
            };
      const saved = await savedUserNotification(
        {
          ...n,
          status,
          senderId: sender.id,
          requestId: r.id,
          receivers: [{ receiverId: r.userId, status }]
        },
        db
      );
      const tokens = await deviceTokensOf([r.userId], db);
      if (tokens.length > 0) {
        await pushNotification({
          title: saved.title,
          body: saved.content,
          image: sender.profilePhoto,
          token: tokens
        });
      }
    });
  }
}
