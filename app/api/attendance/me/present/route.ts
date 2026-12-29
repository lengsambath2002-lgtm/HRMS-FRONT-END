import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { getAttendanceByUserPresent } from '@/lib/server/attendance/attendance-report-service';
import { dateParam, optionalParam } from '@/lib/server/attendance/util';

/** AttendanceController GET /attendance/me/present?startDate&endDate&filter */
export const GET = route(async (req, { user }) => {
  const startDate = dateParam(req, 'startDate');
  const endDate = dateParam(req, 'endDate');
  const result = await getAttendanceByUserPresent(
    user,
    startDate,
    endDate,
    optionalParam(req, 'filter')
  );
  if (result.attendance.length === 0) {
    return ok(result, 'No attendance records found for the given date range');
  }
  return ok(result, 'Get All Attendance successfully');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
