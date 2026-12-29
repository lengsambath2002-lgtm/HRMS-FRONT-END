import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { badgeCounts } from '@/lib/server/summary/me-overview-service';
import { dateParam } from '@/lib/server/employee/params';

/**
 * MeOverviewController: GET /v1/me/badge-counts — every sidebar badge number in one call. Optional ranges
 * default to the sidebar's: leave one month back to one month ahead, overtime one month back to today.
 */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  const ranges = {
    leaveStart: dateParam(sp, 'leaveStartDate'),
    leaveEnd: dateParam(sp, 'leaveEndDate'),
    overtimeStart: dateParam(sp, 'overtimeStartDate'),
    overtimeEnd: dateParam(sp, 'overtimeEndDate')
  };
  return ok(await badgeCounts(user, ranges), 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
