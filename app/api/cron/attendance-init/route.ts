import { timingSafeEqual } from 'crypto';
import { env } from '@/lib/server/env';
import { fail, ok } from '@/lib/server/http';
import { todayLocal } from '@/lib/server/time';
import { initializeAttendanceForToday } from '@/lib/server/attendance/attendance-service';

/**
 * AttendanceScheduler.initializeAttendance (Spring: every minute). Creates today's (empty) attendance row,
 * with the person's work hours, for every active employee of every company. Idempotent: rows that exist are
 * left alone, so any schedule works. Punches create a missing row themselves (with the same work hours), so
 * once a day after local midnight is enough:
 *   Vercel Cron: { "path": "/api/cron/attendance-init", "schedule": "5 17 * * *" }   (00:05 Asia/Phnom_Penh)
 * Optional catch-up for people added during the day (Pro plan): "5 * * * *".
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
    const today = todayLocal();
    const perCompany = await initializeAttendanceForToday(today);
    const created = Object.values(perCompany).reduce(
      (s, n) => s + Math.max(0, n),
      0
    );
    const failed = Object.values(perCompany).filter((n) => n < 0).length;
    return ok(
      {
        date: today,
        created,
        companies: Object.keys(perCompany).length,
        failed
      },
      'Attendance initialized'
    );
  } catch (e) {
    console.error('[cron] attendance-init failed:', (e as Error)?.message);
    return fail(500, 'Something went wrong.');
  }
}

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
