import 'server-only';
import webpush from 'web-push';
import { sql, nextSeqId, type Db } from '../db';
import { env } from '../env';
import { nowLocal } from '../time';

/**
 * Port of notification/service/WebPushService (browser push with VAPID).
 * Env: WEB_PUSH_VAPID_PUBLIC_KEY, WEB_PUSH_VAPID_PRIVATE_KEY, WEB_PUSH_VAPID_SUBJECT (e.g. mailto:hr@x.com).
 * Without keys, sending is skipped with a warning (subscribing still works).
 */

/** WebPushSubscription entity JSON. */
export interface WebPushSubscription {
  id: number;
  userId: number;
  endpoint: string;
  p256dh: string;
  auth: string;
  createdDate: string;
  updatedDate: string;
}

export interface WebPushSubscriptionRequest {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface WebPushNotificationRequest {
  title?: string | null;
  body?: string | null;
  icon?: string | null;
  badge?: string | null;
  image?: string | null;
  url?: string | null;
  /** only these users; empty/missing sends nothing (NotificationService) */
  userIds?: number[] | null;
}

let configured = false;
function ready(): boolean {
  if (!env.webPushPublicKey || !env.webPushPrivateKey || !env.webPushSubject)
    return false;
  if (!configured) {
    webpush.setVapidDetails(
      env.webPushSubject,
      env.webPushPublicKey,
      env.webPushPrivateKey
    );
    configured = true;
  }
  return true;
}

const COLS = (db: Db) =>
  db`id, user_id, endpoint, p256dh, auth, created_date, updated_date`;

export async function findByEndpoint(
  endpoint: string,
  db: Db = sql
): Promise<WebPushSubscription | null> {
  const [r] = await db`select ${COLS(
    db
  )} from web_push_subscriptions where endpoint = ${endpoint} order by id limit 1`;
  return (r as unknown as WebPushSubscription) ?? null;
}

/**
 * Registers a browser for a user. A browser registered by someone else is moved to this user (the old
 * row is deleted first); the same user's registration gets its new keys.
 */
export async function subscribe(
  userId: number,
  request: WebPushSubscriptionRequest,
  db: Db = sql
): Promise<WebPushSubscription> {
  if (!request?.endpoint || !request.keys?.p256dh || !request.keys?.auth) {
    throw new Error('endpoint and keys are required');
  }
  const existing = await findByEndpoint(request.endpoint, db);
  const now = nowLocal();
  if (existing) {
    if (existing.userId !== userId) {
      await db`delete from web_push_subscriptions where id = ${existing.id}`;
      return subscribe(userId, request, db);
    }
    const [r] = await db`
      update web_push_subscriptions set p256dh = ${
        request.keys.p256dh
      }, auth = ${request.keys.auth}, updated_date = ${now}
      where id = ${existing.id} returning ${COLS(db)}`;
    return r as unknown as WebPushSubscription;
  }
  const id = await nextSeqId('web_push_subscriptions_seq', db);
  const [r] = await db`
    insert into web_push_subscriptions (id, user_id, endpoint, p256dh, auth, created_date, updated_date)
    values (${id}, ${userId}, ${request.endpoint}, ${request.keys.p256dh}, ${
      request.keys.auth
    }, ${now}, ${now})
    returning ${COLS(db)}`;
  return r as unknown as WebPushSubscription;
}

export async function unsubscribe(
  endpoint: string,
  db: Db = sql
): Promise<void> {
  await db`delete from web_push_subscriptions where endpoint = ${endpoint}`;
}

export async function sendNotificationToUser(
  userId: number,
  request: WebPushNotificationRequest
): Promise<void> {
  await sendNotificationToUsers([userId], request);
}

export async function sendNotificationToUsers(
  userIds: number[],
  request: WebPushNotificationRequest
): Promise<void> {
  if (userIds.length === 0) return sendToSubscriptions([], request);
  const subs = await sql`select ${COLS(
    sql
  )} from web_push_subscriptions where user_id in ${sql(userIds)}`;
  await sendToSubscriptions(subs as unknown as WebPushSubscription[], request);
}

/** All subscribed employees of one company. */
export async function sendNotificationToOrganization(
  orgId: string,
  request: WebPushNotificationRequest
): Promise<void> {
  const subs = await sql`
    select ${COLS(sql)} from web_push_subscriptions
    where user_id in (select id from users where organization_id = ${orgId})`;
  await sendToSubscriptions(subs as unknown as WebPushSubscription[], request);
}

/** Sends to each subscription; expired ones (404/410) are removed. Never throws for a failed endpoint. */
async function sendToSubscriptions(
  subs: WebPushSubscription[],
  request: WebPushNotificationRequest
): Promise<void> {
  if (subs.length === 0) {
    console.info('[web-push] no web push subscriptions found');
    return;
  }
  if (!ready()) {
    console.warn('[web-push] VAPID keys are not set; skipping web push');
    return;
  }
  const payload: Record<string, unknown> = {
    title: request.title ?? null,
    body: request.body ?? null
  };
  if (request.icon != null) payload.icon = request.icon;
  if (request.badge != null) payload.badge = request.badge;
  if (request.image != null) payload.image = request.image;
  if (request.url != null) payload.url = request.url;
  const json = JSON.stringify(payload);
  let ok = 0;
  let failed = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          json
        );
        ok++;
      } catch (e: any) {
        failed++;
        const msg = String(e?.message ?? '');
        const status = Number(e?.statusCode);
        if (
          status === 410 ||
          status === 404 ||
          msg.includes('410') ||
          msg.includes('Gone') ||
          msg.includes('expired')
        ) {
          try {
            await unsubscribe(s.endpoint);
          } catch (d) {
            console.warn(
              '[web-push] failed to remove invalid subscription:',
              (d as Error)?.message
            );
          }
        } else {
          console.warn(
            `[web-push] failed to send (status ${
              Number.isNaN(status) ? '?' : status
            })`
          );
        }
      }
    })
  );
  console.info(`[web-push] sent: ${ok} success, ${failed} failed`);
}

/** The VAPID public key browsers need to subscribe. */
export function getPublicKey(): string {
  return env.webPushPublicKey;
}
