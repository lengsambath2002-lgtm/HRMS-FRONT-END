import 'server-only';
import { sql } from '../db';
import { num } from '../core/company-rule-service';
import {
  savedUserNotification,
  pushNotification,
  deviceTokensOf
} from '../core/notification-service';
import { nowLocal } from '../time';
import { ldtMs } from './util';

/**
 * Port of attendance/service/AttendanceReminderService.runAt, used by POST /v1/rules/attendance/reminders/run.
 * Check-in / check-out reminders on working days (not Saturday/Sunday, a public holiday, an attendance
 * exception or approved leave — leave read from form_request kind LEAVE):
 *  - REMINDER_CHECK_IN: no check-in yet, `attendance.remindCheckInMinutes` after the start (+ flex window);
 *  - REMINDER_CHECK_OUT: checked in but not out, `attendance.remindCheckOutMinutes` after the end.
 * Each is sent at most once per person per day.
 *
 * The every-5-minutes @Scheduled job itself belongs to the attendance module (not ported here).
 */
export const CHECK_IN = 'REMINDER_CHECK_IN';
export const CHECK_OUT = 'REMINDER_CHECK_OUT';
const CHECK_IN_STATUS = 0; // ScanStatus.CHECK_IN ordinal

/** Minutes since midnight of "HH:mm[:ss]", null when unreadable. */
function minutesOf(s: string | null | undefined): number | null {
  if (s == null || s.trim() === '') return null;
  const m = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(s.trim());
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return +m[1] * 60 + +m[2] + (m[3] ? +m[3] / 60 : 0);
}

const hhmm = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(
    Math.floor(min % 60)
  ).padStart(2, '0')}`;

/** One pass at `now` ("yyyy-MM-ddTHH:mm:ss", app zone); returns how many reminders were sent. */
export async function runAt(
  now: string,
  onlyOrgId: string | null
): Promise<number> {
  const today = now.substring(0, 10);
  const dow = new Date(ldtMs(today)).getUTCDay();
  if (dow === 0 || dow === 6) return 0;
  const t = minutesOf(now.substring(11, 19))!;
  let sent = 0;
  const orgs =
    onlyOrgId != null
      ? await sql`select id from organization where id = ${onlyOrgId}`
      : await sql`select id from organization`;
  for (const { id: orgId } of orgs) {
    const [hol] =
      await sql`select count(*)::int as n from public_holidays where date = ${today} and org_id = ${orgId}`;
    if (hol.n > 0) continue;
    const inAfter = Math.round(
      await num(orgId, 'attendance', 'remindCheckInMinutes')
    );
    const outAfter = Math.round(
      await num(orgId, 'attendance', 'remindCheckOutMinutes')
    );
    if (inAfter <= 0 && outAfter <= 0) continue;
    const users = await sql`
      select u.id, u.active_status, h.start_work_time, h.end_work_time, h.flex_minutes, h.id as h_id
      from users u left join seting_hours h on h.id = u.default_work_hour_set_id
      where u.organization_id = ${orgId} order by u.id desc`;
    for (const u of users) {
      if (String(u.activeStatus ?? '').toUpperCase() === 'N') continue;
      if (u.hId == null) continue;
      let start = minutesOf(u.startWorkTime);
      const end = minutesOf(u.endWorkTime);
      if (start == null || end == null) continue;
      if (u.flexMinutes != null) start = (start + u.flexMinutes) % 1440;
      // LocalTime arithmetic wraps at midnight
      const plus = (a: number, b: number) => (((a + b) % 1440) + 1440) % 1440;
      const dueIn = inAfter > 0 && !(t < plus(start, inAfter)) && t < end;
      const dueOut =
        outAfter > 0 && !(t < plus(end, outAfter)) && t < 23 * 60 + 30;
      if (!dueIn && !dueOut) continue;

      const [off] = await sql`
        select (select count(*) from form_request where user_id = ${u.id} and form_kind = 'LEAVE' and status = 'APPROVED'
                  and ${today}::date between start_date and end_date)
             + (select count(*) from att_except where user_id = ${u.id} and ${today}::date between start_date and end_date) as n`;
      if (Number(off.n) > 0) continue;

      const scans = await sql`
        select s.scan_status from attendances a join attendance_scans s on s.attendance_id = a.id
        where a.user_id = ${u.id} and a.date = ${today} order by s.scan_order`;
      const checkedIn = scans.some((s) => s.scanStatus === CHECK_IN_STATUS);
      const open =
        scans.length > 0 &&
        scans[scans.length - 1].scanStatus === CHECK_IN_STATUS;

      if (dueIn && !checkedIn && !(await alreadySent(u.id, CHECK_IN, today))) {
        await send(
          u.id,
          CHECK_IN,
          'Time to check in',
          `You have not checked in yet today. Your day started at ${hhmm(
            start
          )}.`,
          today
        );
        sent++;
      } else if (
        dueOut &&
        open &&
        !(await alreadySent(u.id, CHECK_OUT, today))
      ) {
        await send(
          u.id,
          CHECK_OUT,
          "Don't forget to check out",
          `You are still checked in. Your day ended at ${hhmm(end)}.`,
          today
        );
        sent++;
      }
    }
  }
  if (sent > 0) console.info(`[reminders] Sent ${sent} attendance reminder(s)`);
  return sent;
}

async function alreadySent(
  userId: number,
  type: string,
  day: string
): Promise<boolean> {
  const [r] = await sql`
    select count(*)::int as n from user_notification where type = ${type} and start_date = ${day} and request_id = ${userId}`;
  return r.n > 0;
}

async function send(
  userId: number,
  type: string,
  title: string,
  body: string,
  day: string
) {
  await savedUserNotification({
    title,
    content: body,
    type,
    status: 'REMINDER',
    senderId: userId,
    requestId: userId,
    startDate: day,
    endDate: day,
    createdDate: nowLocal(),
    receivers: [{ receiverId: userId, status: 'REMINDER', isRead: false }]
  });
  const tokens = [...new Set(await deviceTokensOf([userId]))];
  if (tokens.length === 0) return;
  try {
    await pushNotification({ title, body, token: tokens });
  } catch (e) {
    // the in-app reminder is saved either way
    console.debug(
      `[reminders] push to user ${userId} failed: ${(e as Error)?.message ?? e}`
    );
  }
}
