import 'server-only';
import { sql } from '../db';
import { nowLocal } from '../time';
import { nums } from '../core/company-rule-service';
import {
  savedUserNotification,
  deviceTokensOf,
  pushNotification
} from '../core/notification-service';
import { isHoliday, isOff } from './attendance-service';
import { dayOfWeek, hms, secondsOf } from './util';

/**
 * Port of AttendanceReminderService: check-in / check-out reminders on working days (not Saturday/Sunday,
 * a public holiday, an attendance exception or approved leave):
 * - REMINDER_CHECK_IN: no check-in yet, `attendance.remindCheckInMinutes` after the start (+ flexible window);
 * - REMINDER_CHECK_OUT: checked in but not out, `attendance.remindCheckOutMinutes` after the end.
 * Each is sent at most once per person per day (in-app notification + phone push when registered).
 */
export const CHECK_IN = 'REMINDER_CHECK_IN';
export const CHECK_OUT = 'REMINDER_CHECK_OUT';

const LATEST_OUT_REMINDER = 23 * 3600 + 30 * 60;

/** One pass at `now` ("yyyy-MM-ddTHH:mm:ss…" in the app zone); returns how many reminders were sent. */
export async function runAt(
  now: string = nowLocal(),
  onlyOrgId: string | null = null
): Promise<number> {
  const today = now.slice(0, 10);
  const dow = dayOfWeek(today);
  if (dow === 6 || dow === 0) return 0;
  const t = secondsOf(now.slice(11, 19))!;
  let sent = 0;
  const orgs = await sql`select id from organization order by id`;
  for (const { id: orgId } of orgs) {
    if (onlyOrgId != null && onlyOrgId !== orgId) continue;
    try {
      if (await isHoliday(orgId, today)) continue;
      const rules = await nums(orgId);
      const inAfter = Math.round(rules['attendance.remindCheckInMinutes']);
      const outAfter = Math.round(rules['attendance.remindCheckOutMinutes']);
      if (inAfter <= 0 && outAfter <= 0) continue;
      const people = await sql`
        select u.id, u.profile_photo, h.start_work_time, h.end_work_time, h.flex_minutes
        from users u left join seting_hours h on h.id = u.default_work_hour_set_id
        where u.organization_id = ${orgId} and upper(coalesce(u.active_status, '')) <> 'N'
        order by u.id desc`;
      for (const u of people) {
        let start = secondsOf(u.startWorkTime);
        const end = secondsOf(u.endWorkTime);
        if (start == null || end == null) continue;
        if (u.flexMinutes != null) start = (start + u.flexMinutes * 60) % 86400;
        // LocalTime arithmetic wraps at midnight
        const inAt = (start + inAfter * 60) % 86400;
        const outAt = (end + outAfter * 60) % 86400;
        const dueIn = inAfter > 0 && t >= inAt && t < end;
        const dueOut = outAfter > 0 && t >= outAt && t < LATEST_OUT_REMINDER;
        if (!dueIn && !dueOut) continue;
        if (await isOff(u.id, today)) continue;
        const scans = await sql`
          select s.scan_status from attendances a join attendance_scans s on s.attendance_id = a.id
          where a.user_id = ${u.id} and a.date = ${today}::date order by a.id, s.scan_order`;
        const checkedIn = scans.some((s) => s.scanStatus === 0);
        const open =
          scans.length > 0 && scans[scans.length - 1].scanStatus === 0;
        if (
          dueIn &&
          !checkedIn &&
          !(await alreadySent(u.id, CHECK_IN, today))
        ) {
          await send(
            u.id,
            CHECK_IN,
            'Time to check in',
            `You have not checked in yet today. Your day started at ${hms(
              start
            ).slice(0, 5)}.`,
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
            `You are still checked in. Your day ended at ${hms(end).slice(
              0,
              5
            )}.`,
            today
          );
          sent++;
        }
      }
    } catch (e) {
      console.warn(
        '[cron] attendance reminders failed for a company:',
        (e as Error)?.message
      );
    }
  }
  if (sent > 0) console.info(`Sent ${sent} attendance reminder(s)`);
  return sent;
}

async function alreadySent(
  userId: number,
  type: string,
  day: string
): Promise<boolean> {
  const [r] = await sql`
    select count(*)::int as n from user_notification where type = ${type} and start_date = ${day}::date and request_id = ${userId}`;
  return (r?.n ?? 0) > 0;
}

async function send(
  userId: number,
  type: string,
  title: string,
  body: string,
  day: string
): Promise<void> {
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
  // the in-app reminder is saved either way; Spring pushed to the phone (FCM) only
  try {
    const tokens = [...new Set(await deviceTokensOf([userId]))];
    if (tokens.length) await pushNotification({ title, body, token: tokens });
  } catch (e) {
    console.debug('[cron] reminder push failed:', (e as Error)?.message);
  }
}
