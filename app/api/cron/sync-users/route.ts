import { timingSafeEqual } from 'crypto';
import { env } from '@/lib/server/env';
import { fail, ok } from '@/lib/server/http';
import { syncUsersDaily } from '@/lib/server/core/user-service';

/**
 * UserService.syncUsersDaily (@Scheduled every 24 h). The Spring job body is commented out, so this
 * only answers. Vercel Cron: { "path": "/api/cron/sync-users", "schedule": "0 0 * * *" }.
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
    await syncUsersDaily();
    return ok(null, 'Users synced');
  } catch (e) {
    console.error('[cron] sync-users failed:', (e as Error)?.message);
    return fail(500, 'Something went wrong.');
  }
}

export const dynamic = 'force-dynamic';
