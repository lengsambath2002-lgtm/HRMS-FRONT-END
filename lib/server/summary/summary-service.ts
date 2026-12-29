import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { loadCurrentUser } from '../core/user-service';
import { getLeaveStatus } from '../leave/leave-balance-service';

/** Port of summary/service/SummaryService and summary/dto/SummaryDTO. */

export interface SummaryDTO {
  attendanceCount: number;
  leaveBalances: Record<string, number>;
}

/**
 * GET /summary?year: leave balances of the year (LeaveBalanceService.getLeaveStatus, which counts used days
 * from approved LEAVE form_requests) and the number of attendance records (days) in that year.
 */
export async function getSummaryByUser(
  p: Principal,
  year: number
): Promise<SummaryDTO> {
  const user = await loadCurrentUser(p);
  const leaveBalances = await getLeaveStatus(p, year);
  const attendanceCount = await countAttendanceDays(
    user.id,
    `${pad4(year)}-01-01`,
    `${pad4(year)}-12-31`
  );
  return { attendanceCount, leaveBalances };
}

/**
 * AttendanceRepository.countByUserAndDateBetween — a small read-only query kept here on purpose (the
 * attendance module owns the table; it has no count helper).
 */
export async function countAttendanceDays(
  userId: number,
  from: string,
  to: string,
  db: Db = sql
): Promise<number> {
  const [r] =
    await db`select count(*)::int as n from attendances where user_id = ${userId} and date between ${from} and ${to}`;
  return r.n;
}

const pad4 = (y: number) => String(y).padStart(4, '0');
