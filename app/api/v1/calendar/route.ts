import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requireValid } from '@/lib/server/core/date-ranges';
import { overview } from '@/lib/server/calendar/calendar-overview-service';
import { isoDateParam } from '@/lib/server/calendar/util';

/** GET /api/v1/calendar?from&to[&dvsn_CD]: { events, holidays, teamLeave } (a part that fails is null). */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  const from = isoDateParam(sp, 'from');
  const to = isoDateParam(sp, 'to');
  requireValid(from, to, 'from', 'to'); // at most 366 days
  return ok(await overview(user, from, to, sp.get('dvsn_CD')), 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
