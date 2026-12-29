import { timingSafeEqual } from 'crypto';
import { env } from '@/lib/server/env';
import { fail, ok } from '@/lib/server/http';
import { applyDueAssignments } from '@/lib/server/org/assignment-service';

/**
 * AssignmentService.applyDueAssignments (@Scheduled cron "0 5 0 * * *", server time = Asia/Phnom_Penh):
 * starts primary assignments that take effect today ("today" in APP_TIME_ZONE), company by company.
 * Vercel Cron (UTC): { "path": "/api/cron/apply-assignments", "schedule": "5 17 * * *" }.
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
    return ok(await applyDueAssignments(), 'Assignments applied');
  } catch (e) {
    console.error('[cron] apply-assignments failed:', (e as Error)?.message);
    return fail(500, 'Something went wrong.');
  }
}

export const dynamic = 'force-dynamic';
