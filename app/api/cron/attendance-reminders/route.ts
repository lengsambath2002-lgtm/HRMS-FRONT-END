import { timingSafeEqual } from 'crypto';
import { env } from '@/lib/server/env';
import { fail, ok } from '@/lib/server/http';
import { nowLocal } from '@/lib/server/time';
import { runAt } from '@/lib/server/attendance/attendance-reminder-service';

/**
 * AttendanceReminderService.run (Spring: every 5 minutes, "0 *\/5 * * * *"). Sends each check-in / check-out
 * reminder at most once per person per day, so a late or repeated run is harmless.
 *   Vercel Cron (Pro plan): { "path": "/api/cron/attendance-reminders", "schedule": "*\/5 * * * *" }
 * Hobby plan (one run a day) cannot do this; use Supabase pg_cron + pg_net to call this route every 5 minutes.
 */
function authorized(req: Request): boolean {
  const secret = env.cronSecret;
  const header = req.headers.get('authorization') ?? '';
  if (!secret) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  if (!authorized(req)) return fail(401, 'Sign in first.');
  try {
    const now = nowLocal();
    const sent = await runAt(now);
    return ok({ at: now, sent }, 'Attendance reminders sent');
  } catch (e) {
    console.warn('[cron] attendance reminders failed:', (e as Error)?.message);
    return fail(500, 'Something went wrong.');
  }
}

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
