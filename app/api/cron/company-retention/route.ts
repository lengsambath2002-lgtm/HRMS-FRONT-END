import { timingSafeEqual } from 'crypto';
import { env } from '@/lib/server/env';
import { fail, ok } from '@/lib/server/http';
import { run } from '@/lib/server/platform/company-data-retention';

/**
 * CompanyDataRetention.run (Spring: 04:15 Asia/Phnom_Penh daily) = 21:15 UTC.
 * Vercel Cron: { "path": "/api/cron/company-retention", "schedule": "15 21 * * *" }. Needs Authorization: Bearer CRON_SECRET.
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
    const result = await run();
    return ok(result, 'Retention run finished');
  } catch (e) {
    console.error('[cron] company-retention failed:', (e as Error)?.message);
    return fail(500, 'Something went wrong.');
  }
}

export const dynamic = 'force-dynamic';
export const maxDuration = 300;
