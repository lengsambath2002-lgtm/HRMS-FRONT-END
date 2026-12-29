import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { isHrAdmin } from '../auth';
import { notFound } from '../http';
import type { RequestStatus } from '../requests/kinds';
import { loadCurrentUser } from '../core/user-service';
import { selectUsers, type UserRow } from '../core/user-model';
import { toUserDto, type UserDto } from '../core/dto-converter';

/**
 * Port of leave/service/LeaveQueryService (the parts other modules use). Leave requests are form_request rows
 * with form_kind 'LEAVE' (docs/REQUESTS_DESIGN.md): typed columns leave_type_id, start_date, end_date,
 * start_shift, end_shift (0 MORNING, 1 EVENING/afternoon), days, file. Never the old `leave` table.
 */

/** Requests that hold days (Spring: REQUEST, PENDING, ACCEPTED, i.e. not REJECTED / CANCELLED). */
export const LEAVE_ACTIVE_STATUSES: RequestStatus[] = [
  'PENDING',
  'IN_APPROVAL',
  'APPROVED'
];
/** Requests still waiting for a decision (Spring: REQUEST, PENDING). */
export const LEAVE_WAITING_STATUSES: RequestStatus[] = [
  'PENDING',
  'IN_APPROVAL'
];

/** WorkShift names by ordinal (start_shift / end_shift). */
export const WORK_SHIFTS = ['MORNING', 'EVENING'] as const;
export type WorkShiftName = (typeof WORK_SHIFTS)[number];
export const shiftName = (
  n: number | null | undefined
): WorkShiftName | null => (n == null ? null : WORK_SHIFTS[n] ?? null);

/** The old LeaveStatus a unified status corresponds to (for responses that kept the old shape). */
export function legacyLeaveStatus(
  s: RequestStatus
): 'REQUEST' | 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'CANCELLED' {
  switch (s) {
    case 'PENDING':
      return 'REQUEST';
    case 'IN_APPROVAL':
      return 'PENDING';
    case 'APPROVED':
      return 'ACCEPTED';
    default:
      return s;
  }
}

/** A LEAVE form_request with its typed columns. */
export interface LeaveRequestRow {
  id: number;
  orgId: string;
  userId: number;
  status: RequestStatus;
  leaveTypeId: string | null;
  startDate: string;
  endDate: string;
  startShift: number | null;
  endShift: number | null;
  days: number | null;
  file: string | null;
  reason: string | null;
  submittedAt: string;
  decidedAt: string | null;
}

const LEAVE_COLUMNS = (db: Db) => db`
  r.id, r.org_id, r.user_id, r.status, r.leave_type_id, r.start_date, r.end_date, r.start_shift, r.end_shift,
  r.days, r.file, (r.values_json::jsonb ->> 'reason') as reason, r.submitted_at, r.decided_at`;

/**
 * Days per leave type id (as stored, e.g. "ANNUAL_LEAVE") in an employee's LEAVE requests with these statuses
 * whose start date is in `year` (Spring: EXTRACT(YEAR FROM startDate) = :year). `excludeId`: leave out one request.
 */
export async function usedDaysByType(
  userId: number,
  year: number,
  statuses: RequestStatus[] = ['APPROVED'],
  excludeId?: number | null,
  db: Db = sql
): Promise<Record<string, number>> {
  const rows = await db`
    select r.leave_type_id, coalesce(sum(r.days), 0)::float8 as days
    from form_request r
    where r.user_id = ${userId} and r.form_kind = 'LEAVE' and r.status in ${db(
      statuses
    )}
      and r.leave_type_id is not null
      and r.start_date >= ${`${year}-01-01`}::date and r.start_date <= ${`${year}-12-31`}::date
      ${excludeId != null ? db`and r.id <> ${excludeId}` : db``}
    group by r.leave_type_id`;
  const out: Record<string, number> = {};
  for (const r of rows) out[r.leaveTypeId as string] = Number(r.days);
  return out;
}

/** LeaveQueryService.getCountOfLeavesByLeaveType: approved days per lower-case leave type id in a year. */
export async function getCountOfLeavesByLeaveType(
  userId: number,
  year: number,
  excludeId?: number | null,
  db: Db = sql
): Promise<Record<string, number>> {
  const byType = await usedDaysByType(
    userId,
    year,
    ['APPROVED'],
    excludeId,
    db
  );
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(byType))
    out[k.toLowerCase()] = (out[k.toLowerCase()] ?? 0) + v;
  return out;
}

/** Days per employee and leave type id for a whole company in one query (default: approved), by start-date year. */
export async function usedDaysByUserAndType(
  orgId: string,
  year: number,
  statuses: RequestStatus[] = ['APPROVED'],
  db: Db = sql
): Promise<Map<number, Record<string, number>>> {
  const rows = await db`
    select r.user_id, r.leave_type_id, coalesce(sum(r.days), 0)::float8 as days
    from form_request r
    where r.org_id = ${orgId} and r.form_kind = 'LEAVE' and r.status in ${db(
      statuses
    )}
      and r.leave_type_id is not null
      and r.start_date >= ${`${year}-01-01`}::date and r.start_date <= ${`${year}-12-31`}::date
    group by r.user_id, r.leave_type_id`;
  const out = new Map<number, Record<string, number>>();
  for (const r of rows) {
    const m = out.get(r.userId) ?? {};
    m[r.leaveTypeId as string] = Number(r.days);
    out.set(r.userId, m);
  }
  return out;
}

/** Number of LEAVE requests (any status, any company) and balances using a leave type (CompanyLeaveTypeController.delete). */
export async function countLeaveTypeUses(
  leaveTypeId: string,
  db: Db = sql
): Promise<number> {
  const [r] = await db`
    select (select count(*) from form_request where leave_type_id = ${leaveTypeId})::int
         + (select count(*) from leave_balance where leave_type_id = ${leaveTypeId})::int as n`;
  return Number(r.n);
}

export interface LeavesInRangeOptions {
  /** default: PENDING, IN_APPROVAL, APPROVED */
  statuses?: RequestStatus[];
  /** only these employees (users.id) */
  userIds?: number[];
  /** department_code ILIKE %code% (Spring's dvsn_CD filter); null/'' = all */
  departmentCode?: string | null;
  /** only employees with active_status 'Y' (Spring's calendar queries did) */
  activeOnly?: boolean;
}

/**
 * LEAVE requests of a company overlapping [from, to] (start_date <= to and end_date >= from), ordered by start date.
 * Default statuses hold days (pending + approved). Use `{statuses: ['APPROVED']}` for time actually off.
 */
export async function leavesInRange(
  orgId: string,
  from: string,
  to: string,
  opts: LeavesInRangeOptions = {},
  db: Db = sql
): Promise<LeaveRequestRow[]> {
  const statuses = opts.statuses ?? LEAVE_ACTIVE_STATUSES;
  if (opts.userIds && opts.userIds.length === 0) return [];
  const code = opts.departmentCode ?? '';
  const rows = await db`
    select ${LEAVE_COLUMNS(db)}
    from form_request r
    join users u on u.id = r.user_id
    left join department d on d.id = u.department_id
    where r.org_id = ${orgId} and r.form_kind = 'LEAVE' and r.status in ${db(
      statuses
    )}
      and r.start_date <= ${to}::date and r.end_date >= ${from}::date
      ${opts.userIds ? db`and r.user_id in ${db(opts.userIds)}` : db``}
      ${opts.activeOnly ? db`and u.active_status = 'Y'` : db``}
      ${
        code !== '' ? db`and d.department_code ilike ${'%' + code + '%'}` : db``
      }
    order by r.start_date asc, r.id asc`;
  return rows as unknown as LeaveRequestRow[];
}

/** Approved LEAVE requests of these employees overlapping [from, to] (attendance, salary, reports). */
export function approvedLeavesOfUsers(
  orgId: string,
  userIds: number[],
  from: string,
  to: string,
  db: Db = sql
): Promise<LeaveRequestRow[]> {
  return leavesInRange(
    orgId,
    from,
    to,
    { statuses: ['APPROVED'], userIds },
    db
  );
}

/** One LEAVE request of the company, or 404 "Leave request not found." (LeaveRules.leaveInCompany). */
export async function leaveInCompany(
  orgId: string,
  id: number,
  db: Db = sql
): Promise<LeaveRequestRow> {
  const [r] = await db`
    select ${LEAVE_COLUMNS(db)} from form_request r
    where r.id = ${id} and r.org_id = ${orgId} and r.form_kind = 'LEAVE'`;
  if (!r) throw notFound('Leave request not found.');
  return r as unknown as LeaveRequestRow;
}

/** Owner (users.id) of a LEAVE request of the company, or null (NotificationService used getLeaveById(..).user.id). */
export async function leaveRequestOwnerId(
  orgId: string,
  id: number,
  db: Db = sql
): Promise<number | null> {
  const [r] = await db`
    select user_id from form_request where id = ${id} and org_id = ${orgId} and form_kind = 'LEAVE'`;
  return r ? (r.userId as number) : null;
}

/** LeaveByUserListDTO (calendar "team leave"): leaveId, dates, reason, workDayFraction, status (old names), user, shifts. */
export interface LeaveByUserListDto {
  leaveId: number;
  startDate: string;
  endDate: string;
  reason: string | null;
  workDayFraction: number | null;
  status: ReturnType<typeof legacyLeaveStatus>;
  user: UserDto | null;
  startShift: WorkShiftName | null;
  endShift: WorkShiftName | null;
}

/**
 * LeaveQueryService.getAllLeavesInTimeframe: leave of the company in a range for the team calendar. HR sees every
 * department (optional dvsn_CD filter), everyone else only their own department code. Rejected and cancelled
 * requests are left out; active employees only; ordered by start date. `status` keeps the old LeaveStatus names
 * (REQUEST / PENDING / ACCEPTED) like the Spring DTO.
 */
export async function getAllLeavesInTimeframe(
  p: Principal,
  startDate: string,
  endDate: string,
  dvsnCd: string | null | undefined,
  db: Db = sql
): Promise<LeaveByUserListDto[]> {
  const me = await loadCurrentUser(p);
  const code =
    isHrAdmin(p) || me.roles.includes('HR_ADMIN')
      ? dvsnCd ?? null
      : me.department?.departmentCode ?? null;
  const leaves = await leavesInRange(
    p.orgId,
    startDate,
    endDate,
    { departmentCode: code, activeOnly: true },
    db
  );
  const users = await usersById(
    p.orgId,
    [...new Set(leaves.map((l) => l.userId))],
    db
  );
  return leaves.map((l) => ({
    leaveId: l.id,
    startDate: l.startDate,
    endDate: l.endDate,
    reason: l.reason,
    workDayFraction: l.days,
    status: legacyLeaveStatus(l.status),
    user: users.has(l.userId) ? toUserDto(users.get(l.userId)!) : null,
    startShift: shiftName(l.startShift),
    endShift: shiftName(l.endShift)
  }));
}

async function usersById(
  orgId: string,
  ids: number[],
  db: Db
): Promise<Map<number, UserRow>> {
  if (ids.length === 0) return new Map();
  const rows = await selectUsers(
    db`u.organization_id = ${orgId} and u.id in ${db(ids)}`,
    undefined,
    db
  );
  return new Map(rows.map((u) => [u.id, u]));
}

/**
 * LeaveQueryService.pendingApprovalCount: open LEAVE requests (PENDING / IN_APPROVAL) overlapping the range the
 * signed-in user has to act on. HR admin: every other employee's open request of the company. Manager: requests
 * whose current (lowest undecided) step is theirs. Null for anyone else (the old list refused them).
 * Delegations are not counted here (the request engine's /v1/approvals/counts does that).
 */
export async function pendingApprovalCount(
  p: Principal,
  startDate: string,
  endDate: string,
  db: Db = sql
): Promise<number | null> {
  const me = await loadCurrentUser(p);
  if (me.roles.includes('HR_ADMIN')) {
    const [r] = await db`
      select count(*)::int as n from form_request r join users u on u.id = r.user_id
      where r.org_id = ${p.orgId} and r.form_kind = 'LEAVE' and r.status in ('PENDING', 'IN_APPROVAL')
        and r.start_date <= ${endDate}::date and r.end_date >= ${startDate}::date
        and u.active_status = 'Y' and r.user_id <> ${me.id}`;
    return Number(r.n);
  }
  if (me.roles.includes('MANAGER_ADMIN')) {
    const [r] = await db`
      select count(*)::int as n from form_request r
      where r.org_id = ${p.orgId} and r.form_kind = 'LEAVE' and r.status in ('PENDING', 'IN_APPROVAL')
        and r.start_date <= ${endDate}::date and r.end_date >= ${startDate}::date
        and exists (
          select 1 from form_request_step s
          where s.request_id = r.id and s.approver_id = ${me.id} and s.decision is null
            and s.level = (select min(s2.level) from form_request_step s2 where s2.request_id = r.id and s2.decision is null))`;
    return Number(r.n);
  }
  return null;
}
