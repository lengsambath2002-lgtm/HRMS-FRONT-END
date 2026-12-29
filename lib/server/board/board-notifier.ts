import 'server-only';
import { sql, type Db } from '@/lib/server/db';
import { nowLocal, todayLocal } from '@/lib/server/time';
import {
  savedUserNotification,
  deviceTokensOf,
  pushNotification
} from '@/lib/server/core/notification-service';

/**
 * Port of BoardNotifier: one bell notification (type BOARD_POST, BOARD_MUST_READ or BOARD_REMINDER,
 * request_id = the post's id) for the given people, and a phone push to their devices once the post is saved.
 *
 * send() writes inside the caller's transaction and returns the push to run after commit
 * (Java: TransactionSynchronization.afterCommit + runAsync). A failed push never fails the post.
 */
export const POST = 'BOARD_POST';
export const MUST_READ = 'BOARD_MUST_READ';
export const REMINDER = 'BOARD_REMINDER';
const MAX_BODY = 160;

export interface Sent {
  /** how many people were notified */
  count: number;
  /** run after the transaction committed; never throws */
  push: () => Promise<void>;
}

const NOTHING: Sent = { count: 0, push: async () => {} };

export async function send(
  type: string,
  postId: number,
  senderId: number,
  to: { id: number }[],
  title: string,
  body: string,
  db: Db = sql
): Promise<Sent> {
  const ids = [...new Set(to.filter(Boolean).map((u) => u.id))];
  if (ids.length === 0) return NOTHING;
  const text = shorten(body);
  const now = nowLocal();
  const today = todayLocal();
  const n = await savedUserNotification(
    {
      type,
      title: shorten(title),
      content: text,
      status: 'BOARD',
      senderId,
      requestId: postId,
      startDate: today,
      endDate: today,
      createdDate: now
    },
    db
  );
  const rows = ids.map((receiverId) => ({
    notificationId: n.notificationId,
    receiverId,
    status: 'BOARD',
    isRead: false,
    createdDate: now
  }));
  // one statement per 1000 rows (saveAll), instead of a round trip per person
  for (let i = 0; i < rows.length; i += 1000) {
    await db`insert into user_notification_receivers ${db(
      rows.slice(i, i + 1000)
    )}`;
  }
  return { count: ids.length, push: () => pushToPhones(ids, n.title, text) };
}

async function pushToPhones(
  userIds: number[],
  title: string,
  body: string
): Promise<void> {
  try {
    const tokens = [
      ...new Set(
        (await deviceTokensOf(userIds)).filter(
          (t) => t != null && t.trim() !== ''
        )
      )
    ];
    // FCM takes at most 500 tokens per call
    for (let i = 0; i < tokens.length; i += 500) {
      await pushNotification({ title, body, token: tokens.slice(i, i + 500) });
    }
  } catch (e) {
    console.debug('[board] push failed:', (e as Error)?.message);
  }
}

function shorten(s: string | null | undefined): string {
  if (s == null) return '';
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length <= MAX_BODY ? t : t.substring(0, MAX_BODY - 1) + '…';
}
