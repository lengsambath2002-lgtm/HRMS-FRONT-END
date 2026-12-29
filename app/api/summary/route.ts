import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { getSummaryByUser } from '@/lib/server/summary/summary-service';
import { caught, requiredIntParam } from '@/lib/server/employee/params';

/** UserSummaryController: GET /summary?year — leave balances of the year and attendance day count. */
export const GET = route(async (req, { user }) => {
  const year = requiredIntParam(req.nextUrl.searchParams, 'year');
  return caught(
    async () =>
      ok(await getSummaryByUser(user, year), 'Get user summary successfully'),
    (e) => ({ status: 500, message: 'Fail to Get user summary: ' + e.message })
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
