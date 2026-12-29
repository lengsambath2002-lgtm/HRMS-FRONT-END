import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import { listAttendanceLedgerByOrganization } from '@/lib/server/attendance/attendance-report-service';
import { dateParam } from '@/lib/server/attendance/util';

/** TeamAttendanceController GET /team/attendance/ledger?startDate&endDate&dvsn_CD&loginId (list) */
export const GET = route(async (req, { user }) => {
  const startDate = dateParam(req, 'startDate');
  const endDate = dateParam(req, 'endDate');
  const dvsnCd = req.nextUrl.searchParams.get('dvsn_CD') ?? '';
  // List<String> request param: repeated and/or comma-separated values
  const loginIds = req.nextUrl.searchParams
    .getAll('loginId')
    .flatMap((v) => v.split(','));
  await requirePermission(user, 'attendance.manage');
  const response = await listAttendanceLedgerByOrganization(
    user,
    startDate,
    endDate,
    dvsnCd,
    loginIds
  );
  let message: string;
  if (dvsnCd.trim() !== '' && response.length === 0)
    message = 'No attendance data found for department code: ' + dvsnCd;
  else if (response.length === 0)
    message = 'No attendance data found for the selected filters.';
  else message = 'Get Attendances by Organization successfully';
  return ok(response, message);
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
