import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import { forbidden, serverError } from '../http';
import { id as companyId } from '../core/current-company';
import { loadCurrentUser } from '../core/user-service';
import { hasRole } from '../core/user-model';
import { orgOf } from '../core/company-settings';
import {
  dayDetailColumnsSql,
  flaggedCte,
  ledgerColumnsSql,
  toDouble,
  toInt
} from './attendance-sql';
import {
  forEmployee,
  type AttendancePenalty
} from './attendance-penalty-service';
import { sqlTime } from './util';

/** Port of AttendanceReportService: read-only attendance reports (one person's days, the ledger, penalties). */

/** AttendanceDailySummaryDto (field order kept). */
export interface AttendanceDailySummaryDto {
  id: number | null;
  date: string | null;
  loginId: string;
  internalId: string | null;
  departmentName: string | null;
  fullName: string | null;
  startTime: string | null;
  endTime: string | null;
  checkIn: string | null;
  checkOut: string | null;
  lateIn: number | null;
  missIn: number | null;
  earlyOut: number | null;
  missOut: number | null;
  lateTime: string | null;
  earlyOutTime: string | null;
  expDay: string;
  reason: string;
  dayName: string;
  dayOfWeek: string;
  holiday: string;
}

/** UserAttendanceDto (field order kept). */
export interface UserAttendanceDto {
  date: string | null;
  loginId: string;
  internalId: string | null;
  startTime: string | null;
  endTime: string | null;
  checkIn: string | null;
  checkOut: string | null;
  lateIn: number | null;
  missIn: number | null;
  earlyOut: number | null;
  missOut: number | null;
  lateTime: string | null;
  earlyOutTime: string | null;
  expDay: string;
  reason: string;
  dayName: string;
  dayOfWeek: string;
  holiday: string;
}

export interface UserAttendancePresentResponseDto {
  attendance: UserAttendanceDto[];
  lateCount: number;
  missedCount: number;
}

const trim = (s: unknown) => (s == null ? '' : String(s).trim());

async function dayRows(
  orgId: string,
  from: string,
  to: string,
  loginId: string,
  filter: string | null
) {
  return sql`
    ${flaggedCte({
      orgId,
      from,
      to,
      where: sql`u.login_id = ${loginId}`,
      graceMinutes: 1
    })}
    select * from (select ${dayDetailColumnsSql()} from flagged f) x
    where ${filterOn(filter)}
    order by x."date" desc`;
}

/** The report filter, applied to the outer select (columns of dayDetailColumnsSql + late_time). */
function filterOn(filter: string | null) {
  const f = filter ?? null;
  return sql`(${f}::text is null or ${f}::text = ''
    or (${f}::text like '%LT15%' and x.late_in = 1 and extract(epoch from x.late_time::interval) / 60 < 15)
    or (${f}::text like '%15TO60%' and x.late_in = 1 and extract(epoch from x.late_time::interval) / 60 >= 15
        and extract(epoch from x.late_time::interval) / 60 <= 60)
    or (${f}::text like '%GT60%' and x.late_in = 1 and extract(epoch from x.late_time::interval) / 60 > 60)
    or (${f}::text like '%MISS_IN%' and x.miss_in = 1 and x.miss_out = 0)
    or (${f}::text like '%MISS_OUT%' and x.miss_out = 1 and x.miss_in = 0)
    or (${f}::text like '%MISS_BOTH%' and x.miss_in = 1 and x.miss_out = 1))`;
}

/** GET /team/attendance/daily: one person's days in the company (attendance.manage is checked by the route). */
export async function listUserByTypeOfTotalAttendanceByOrganization(
  p: Principal,
  startDate: string,
  endDate: string,
  loginId: string,
  filter: string | null
): Promise<AttendanceDailySummaryDto[]> {
  const rows = await dayRows(companyId(p), startDate, endDate, loginId, filter);
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    loginId: r.loginId,
    internalId: r.internalId,
    departmentName: r.departmentName,
    fullName: r.fullName,
    startTime: sqlTime(r.startWorkTime),
    endTime: sqlTime(r.endWorkTime),
    checkIn: sqlTime(r.checkin),
    checkOut: sqlTime(r.checkout),
    lateIn: r.lateIn,
    missIn: r.missIn,
    earlyOut: r.earlyOut,
    missOut: r.missOut,
    lateTime: sqlTime(r.lateTime),
    earlyOutTime: sqlTime(r.earlyOutTime),
    expDay: trim(r.expDay),
    reason: trim(r.reason),
    dayName: trim(r.dayName),
    dayOfWeek: trim(r.dayOfWeek),
    holiday: trim(r.holidays)
  }));
}

/** GET /attendance/me/present: the signed-in person's days with late and missed counts. */
export async function getAttendanceByUserPresent(
  p: Principal,
  startDate: string,
  endDate: string,
  filter: string | null
): Promise<UserAttendancePresentResponseDto> {
  const user = await loadCurrentUser(p);
  if (startDate > endDate)
    throw serverError('Start date must be after endDate');
  const orgId = orgOf(user);
  if (orgId == null) return { attendance: [], lateCount: 0, missedCount: 0 };
  const rows = await dayRows(orgId, startDate, endDate, user.loginId, filter);
  if (rows.length === 0)
    return { attendance: [], lateCount: 0, missedCount: 0 };
  const list: UserAttendanceDto[] = rows.map((r) => ({
    date: r.date,
    loginId: r.loginId,
    internalId: r.internalId,
    startTime: sqlTime(r.startWorkTime),
    endTime: sqlTime(r.endWorkTime),
    checkIn: sqlTime(r.checkin),
    checkOut: sqlTime(r.checkout),
    lateIn: r.lateIn,
    missIn: r.missIn,
    earlyOut: r.earlyOut,
    missOut: r.missOut,
    lateTime: sqlTime(r.lateTime),
    earlyOutTime: sqlTime(r.earlyOutTime),
    expDay: trim(r.expDay),
    reason: trim(r.reason),
    dayName: trim(r.dayName),
    dayOfWeek: trim(r.dayOfWeek),
    holiday: trim(r.holidays)
  }));
  const lateCount = list.reduce((s, d) => s + (d.lateIn ?? 0), 0);
  const missedIn = list.reduce((s, d) => s + (d.missIn ?? 0), 0);
  const missedOut = list.reduce((s, d) => s + (d.missOut ?? 0), 0);
  return { attendance: list, lateCount, missedCount: missedIn + missedOut };
}

/** The signed-in person's days in the range, without the totals (used by summary / me screens). */
export async function getFirstAndLastScansByUsers(
  p: Principal,
  startDate: string,
  endDate: string
) {
  return (await getAttendanceByUserPresent(p, startDate, endDate, null))
    .attendance;
}

/** AttendanceLedgerDto (field order kept). */
export interface AttendanceLedgerDto {
  loginId: string;
  internalId: string | null;
  departmentName: string | null;
  fullName: string | null;
  profilePhoto: string | null;
  totLateIn1_5: number | null;
  totLateTime1_5: string | null;
  totLateIn5_15: number | null;
  totLateTime5_15: string | null;
  totLateIn15_60: number | null;
  totLateTime15_60: string | null;
  totLateInOver_60: number | null;
  totLateTimeOver_60: string | null;
  totMissIn: number | null;
  totEarlyOut1_5: number | null;
  totEarlyOutTime1_5: string | null;
  totEarlyOut5_15: number | null;
  totEarlyOutTime5_15: string | null;
  totEarlyOut15_60: number | null;
  totEarlyOutTime15_60: string | null;
  totEarlyOutOver_60: number | null;
  totEarlyOutTimeOver_60: string | null;
  totEarlyOut: number | null;
  totMissOut: number | null;
  totEarlyOutTime: string | null;
  totPenalty: number | null;
}

function toLedger(r: any): AttendanceLedgerDto {
  return {
    loginId: r.loginId,
    internalId: r.internalId,
    departmentName: r.departmentName,
    fullName: r.fullName,
    profilePhoto: r.profilePhoto,
    totLateIn1_5: toInt(r.totLate15),
    totLateTime1_5: r.totLateTime15,
    totLateIn5_15: toInt(r.totLate515),
    totLateTime5_15: r.totLateTime515,
    totLateIn15_60: toInt(r.totLate1560),
    totLateTime15_60: r.totLateTime1560,
    totLateInOver_60: toInt(r.totLateInRank60Over),
    totLateTimeOver_60: r.totLateTime60Over,
    totMissIn: toInt(r.totMissIn),
    totEarlyOut1_5: toInt(r.totEarlyOut15),
    totEarlyOutTime1_5: r.totEarlyOutTime15,
    totEarlyOut5_15: toInt(r.totEarlyOut515),
    totEarlyOutTime5_15: r.totEarlyOutTime515,
    totEarlyOut15_60: toInt(r.totEarlyOut1560),
    totEarlyOutTime15_60: r.totEarlyOutTime1560,
    totEarlyOutOver_60: toInt(r.totEarlyOutOver60),
    totEarlyOutTimeOver_60: r.totEarlyOutTimeOver60,
    totEarlyOut: toInt(r.totEarlyOut),
    totMissOut: toInt(r.totMissOut),
    totEarlyOutTime: r.totEarlyOutTime,
    totPenalty: toDouble(r.totPenalty)
  };
}

/**
 * GET /team/attendance/ledger. HR admins: the whole company (optional unit code and login ids);
 * managers: their own unit; anyone else 403.
 */
export async function listAttendanceLedgerByOrganization(
  p: Principal,
  startDate: string,
  endDate: string,
  dvsnCd: string,
  loginIds: string[]
): Promise<AttendanceLedgerDto[]> {
  const user = await loadCurrentUser(p);
  if (startDate > endDate)
    throw serverError('Start date must be after endDate');
  const orgId = companyId(p);
  let rows;
  if (hasRole(user, 'HR_ADMIN')) {
    const ids = loginIds.filter((x) => x !== '');
    const code = dvsnCd ?? '';
    rows = await sql`
      ${flaggedCte({
        orgId,
        from: startDate,
        to: endDate,
        graceMinutes: 1,
        where: sql`u.active_status = 'Y'
          and (${ids.length === 0} or u.login_id in ${sql(
            ids.length ? ids : ['']
          )})
          and (${code} = '' or d.department_code ilike concat('%', ${code}::text, '%'))`
      })}
      select ${ledgerColumnsSql()} from flagged f
      group by f.login_id, f.internal_id, f.department_name, f.full_name, f.profile_photo
      order by f.department_name, f.internal_id`;
  } else if (hasRole(user, 'MANAGER_ADMIN')) {
    // Spring dereferenced the manager's department (a manager without a unit got a 500)
    if (user.departmentId == null) throw serverError();
    rows = await sql`
      ${flaggedCte({
        orgId,
        from: startDate,
        to: endDate,
        graceMinutes: 1,
        where: sql`u.active_status = 'Y' and u.department_id = ${user.departmentId}`
      })}
      select ${ledgerColumnsSql()} from flagged f
      group by f.login_id, f.internal_id, f.department_name, f.full_name, f.profile_photo
      order by f.internal_id`;
  } else {
    throw forbidden('You do not have permission to view this resource');
  }
  return rows.map(toLedger);
}

/** The signed-in person's counted days per year (GET /summary/attendance-penalty, me overview). */
export async function getAttendancePenalty(
  p: Principal,
  startDate: string,
  endDate: string
): Promise<AttendancePenalty[]> {
  const me = await loadCurrentUser(p);
  const orgId = orgOf(me);
  if (orgId == null) return [];
  return forEmployee(orgId, me.loginId, startDate, endDate);
}
