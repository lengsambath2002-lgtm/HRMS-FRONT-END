import 'server-only';
import { sql, type Db } from '../db';
import { deduction } from '../attendance/attendance-penalty-service';

/**
 * AttendancePenaltyService.deduction(orgId, loginId, from, to), as the leave balance uses it: annual leave
 * days the company takes off for late / missed check-ins. 0 unless attendance.penaltyMode is "deduct"
 * (the attendance module checks the mode). The penalty query reads outside any open transaction, as in Spring.
 */
export async function attendanceDeduction(
  orgId: string | null,
  loginId: string | null,
  from: string,
  to: string,
  _db: Db = sql
): Promise<number> {
  if (!orgId || !loginId) return 0;
  return deduction(orgId, loginId, from, to);
}
