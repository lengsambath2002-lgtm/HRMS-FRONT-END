import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { getCurrentYear } from '@/lib/server/core/date-utils';
import { balances } from '@/lib/server/leave/leave-ops-service';
import { parseIntParam } from '@/lib/server/leave/route-helpers';

/** GET /v1/leave-ops/balances?year= — everyone's leave balances for a year (leave.policy). */
export const GET = route(async (req, { user }) => {
  const raw = req.nextUrl.searchParams.get('year');
  const year =
    raw == null || raw === '' ? getCurrentYear() : parseIntParam(raw, 'year');
  return ok(await balances(user, year), 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
