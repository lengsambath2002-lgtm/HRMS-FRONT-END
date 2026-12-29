import { timingSafeEqual } from 'crypto';
import { env } from '@/lib/server/env';
import { fail, ok } from '@/lib/server/http';
import { purgeExpiredOtps } from '@/lib/server/account/auth-codes';

/**
 * AuthCodes.purgeExpiredOtps (Spring: 03:30 Asia/Phnom_Penh daily) = 20:30 UTC.
 * Vercel Cron: { "path": "/api/cron/purge-otps", "schedule": "30 20 * * *" }. Needs Authorization: Bearer CRON_SECRET.
 */
function authorized(req: Request): boolean {
  const secret = env.cronSecret;
  if (!secret) return false;
  const a = Buffer.from(req.headers.get('authorization') ?? '');
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  if (!authorized(req)) return fail(401, 'Sign in first.');
  try {
    const removed = await purgeExpiredOtps();
    return ok({ removed }, 'Expired codes purged');
  } catch (e) {
    console.error('[cron] purge-otps failed:', (e as Error)?.message);
    return fail(500, 'Something went wrong.');
  }
}

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
