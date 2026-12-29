import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { getAttendancePenalty } from '@/lib/server/attendance/attendance-report-service';
import { requiredDateParam } from '@/lib/server/employee/params';

/** UserSummaryController: GET /summary/attendance-penalty?startDate&endDate — my counted penalty days per year. */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  const startDate = requiredDateParam(sp, 'startDate');
  const endDate = requiredDateParam(sp, 'endDate');
  return ok(
    await getAttendancePenalty(user, startDate, endDate),
    'Get attendance penalty successfully'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
