import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import { listUserByTypeOfTotalAttendanceByOrganization } from '@/lib/server/attendance/attendance-report-service';
import {
  dateParam,
  optionalParam,
  stringParam
} from '@/lib/server/attendance/util';

/** TeamAttendanceController GET /team/attendance/daily?startDate&endDate&loginId&filter */
export const GET = route(async (req, { user }) => {
  const startDate = dateParam(req, 'startDate');
  const endDate = dateParam(req, 'endDate');
  const loginId = stringParam(req, 'loginId');
  const filter = optionalParam(req, 'filter');
  await requirePermission(user, 'attendance.manage');
  const response = await listUserByTypeOfTotalAttendanceByOrganization(
    user,
    startDate,
    endDate,
    loginId,
    filter
  );
  return ok(response, 'Get Attendances by Organization successfully');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
