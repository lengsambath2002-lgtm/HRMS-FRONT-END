import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, notFound } from '../http';
import { todayLocal } from '../time';
import * as currentCompany from '../core/current-company';
import {
  defaultDays,
  leaveTypesFor,
  type LeaveType
} from '../core/company-settings';
import { getCurrentYear } from '../core/date-utils';
import { getAllManagers } from '../core/find-level-manager';
import {
  listCompanyUsers,
  loadCurrentUser,
  setUserRoles
} from '../core/user-service';
import {
  loadAttExceptions,
  userEntityJson,
  type Role,
  type UserRow
} from '../core/user-model';
import { requireCanSetBaseRoles } from '../core/role-service';
import { attendanceDeduction } from './attendance-deduction';
import { getCountOfLeavesByLeaveType } from './leave-query-service';

/**
 * Port of leave/service/LeaveBalanceService. Entitlements live in leave_balance (per employee, leave type, year,
 * optional validity period). Days taken are approved LEAVE form_requests (`days`), never the old leave table.
 */

/** Java's IllegalArgumentException: the controllers turn it into 400 "Error: <message>" (or their own wording). */
export class LeaveArgumentError extends Error {}

export interface LeaveBalanceRow {
  id: number;
  userId: number;
  leaveTypeId: string;
  leaveTypeName: string;
  balanceDay: number;
  year: number;
  validFrom: string | null;
  validUntil: string | null;
}

const BALANCE_COLUMNS = (db: Db) => db`
  b.id, b.user_id, b.leave_type_id, t.name as leave_type_name, b.balance_day, b.year, b.valid_from, b.valid_until`;

/** LeaveBalanceService.getLeaveBalances(year) for any employee: their leave_balance rows of a year. */
export async function getLeaveBalances(
  userId: number,
  year: number,
  db: Db = sql
): Promise<LeaveBalanceRow[]> {
  const rows = await db`
    select ${BALANCE_COLUMNS(
      db
    )} from leave_balance b join leave_type t on t.id = b.leave_type_id
    where b.user_id = ${userId} and b.year = ${year} order by b.id`;
  return rows as unknown as LeaveBalanceRow[];
}

/** One employee's balance of a type and year, or null. */
export async function findBalance(
  userId: number,
  leaveTypeId: string,
  year: number,
  db: Db = sql
): Promise<LeaveBalanceRow | null> {
  const [r] = await db`
    select ${BALANCE_COLUMNS(
      db
    )} from leave_balance b join leave_type t on t.id = b.leave_type_id
    where b.user_id = ${userId} and b.leave_type_id = ${leaveTypeId} and b.year = ${year} order by b.id limit 1`;
  return (r as unknown as LeaveBalanceRow) ?? null;
}

/** The period of a company's balances for a year (first dated balance), if HR generated one. */
export async function periodOf(
  orgId: string,
  year: number,
  db: Db = sql
): Promise<LeaveBalanceRow | null> {
  const [r] = await db`
    select ${BALANCE_COLUMNS(
      db
    )} from leave_balance b join leave_type t on t.id = b.leave_type_id
    join users u on u.id = b.user_id
    where b.year = ${year} and u.organization_id = ${orgId} and b.valid_until is not null order by b.id limit 1`;
  return (r as unknown as LeaveBalanceRow) ?? null;
}

// ------------------------------------------------------------------ generating balances

const isDate = (s: unknown): s is string =>
  typeof s === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s + 'T00:00:00Z')) &&
  new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
export { isDate as isIsoDate };

/**
 * initialLeaveBalancePeriod: generate the year's balances, then date them: days can be used from `from` until
 * `until` and expire after it. Returns the number of balances of the company for that year.
 */
export async function initialLeaveBalancePeriod(
  p: Principal,
  from: string,
  until: string
): Promise<number> {
  if (!from || !until)
    throw new LeaveArgumentError(
      'Choose both a start date and an expiry date.'
    );
  if (until < from)
    throw new LeaveArgumentError(
      'The expiry date must be on or after the start date.'
    );
  if (until.slice(0, 4) !== from.slice(0, 4)) {
    throw new LeaveArgumentError(
      'Start and expiry must be in the same year (balances are counted per year).'
    );
  }
  const year = Number(from.slice(0, 4));
  const orgId = currentCompany.id(p);
  return sql.begin(async (tx) => {
    await initialLeaveBalance(p, year, tx);
    const rows = await tx`
      update leave_balance b set valid_from = ${from}::date, valid_until = ${until}::date
      from users u where u.id = b.user_id and u.organization_id = ${orgId} and b.year = ${year}
      returning b.id`;
    return rows.length;
  }) as Promise<number>;
}

type WorkType = 'FULL_TIME' | 'PART_TIME' | 'FLEXIBLE';
const workTypeOf = (u: UserRow): WorkType =>
  u.defaultWorkHour?.workHourSet?.workType ?? 'FULL_TIME';
const hiredInYear = (u: UserRow, year: number) =>
  u.hiredDate != null &&
  u.hiredDate >= `${year}-01-01` &&
  u.hiredDate <= `${year}-12-31`;

/** Days a month of work earns a mid-year hire: 21+ worked days 1.5, 16–20 days 1, fewer 0. */
const monthlyProratedLeave = (daysWorked: number) =>
  daysWorked >= 21 ? 1.5 : daysWorked >= 16 ? 1.0 : 0.0;

/** Per user (hired in `year`) and month (1–12): attendance rows with at least one scan, from the hire date on. */
async function workedDaysByMonth(
  userIds: number[],
  year: number,
  db: Db
): Promise<Map<number, Map<number, number>>> {
  const out = new Map<number, Map<number, number>>();
  if (userIds.length === 0) return out;
  const rows = await db`
    select a.user_id, extract(month from a.date)::int as m, count(*)::int as n
    from attendances a join users u on u.id = a.user_id
    where a.user_id in ${db(userIds)} and a.date >= u.hired_date
      and a.date >= ${`${year}-01-01`}::date and a.date <= ${`${year}-12-31`}::date
      and exists (select 1 from attendance_scans s where s.attendance_id = a.id)
    group by a.user_id, extract(month from a.date)`;
  for (const r of rows) {
    const m = out.get(r.userId) ?? new Map<number, number>();
    m.set(r.m, r.n);
    out.set(r.userId, m);
  }
  return out;
}

/**
 * calculateLeaveBalance: annual leave of a full-time employee = company days + 1 after 3 years, + 2 after 7 years;
 * hired during the year: prorated per month worked only; part-time: 12 days. Other types: the company's days.
 */
function calculateLeaveBalance(
  u: UserRow,
  type: LeaveType,
  year: number,
  companyDays: number,
  worked: Map<number, number> | undefined
): number {
  if (type.id.toUpperCase() !== 'ANNUAL_LEAVE') return companyDays;
  if (workTypeOf(u) === 'PART_TIME') return 12.0;
  if (hiredInYear(u, year)) {
    let total = 0;
    for (let month = Number(u.hiredDate!.slice(5, 7)); month <= 12; month++) {
      total += monthlyProratedLeave(worked?.get(month) ?? 0);
    }
    return total;
  }
  let base = companyDays;
  const hiredYear = u.hiredDate ? Number(u.hiredDate.slice(0, 4)) : null;
  const years = hiredYear == null || hiredYear >= year ? 0 : year - hiredYear;
  if (years >= 7) base += 2.0;
  else if (years >= 3) base += 1.0;
  return base;
}

/**
 * initialLeaveBalance(year): every employee of the signed-in user's company gets a balance for each leave type the
 * company offers. Existing balances are kept, except annual leave of people hired that year (recalculated) and
 * maternity / work-related leave (set back to the company's days).
 */
export async function initialLeaveBalance(
  p: Principal,
  year: number,
  db?: Db
): Promise<void> {
  const run = async (tx: Db) => {
    const orgId = currentCompany.id(p);
    const users = await listCompanyUsers(orgId, tx);
    const types = await leaveTypesFor(orgId, tx);
    const companyDays = new Map<string, number>();
    for (const t of types)
      companyDays.set(t.id, await defaultDays(orgId, t, tx));
    const existing = new Map<string, { id: number; balanceDay: number }>();
    if (users.length) {
      for (const b of await tx`
        select id, user_id, leave_type_id, balance_day from leave_balance
        where year = ${year} and user_id in ${tx(
          users.map((u) => u.id)
        )} order by id`) {
        const k = `${b.userId}|${b.leaveTypeId}`;
        if (!existing.has(k))
          existing.set(k, { id: b.id, balanceDay: b.balanceDay });
      }
    }
    const worked = await workedDaysByMonth(
      users.filter((u) => hiredInYear(u, year)).map((u) => u.id),
      year,
      tx
    );
    for (const u of users) {
      for (const t of types) {
        const days = companyDays.get(t.id) ?? 0;
        const b = existing.get(`${u.id}|${t.id}`);
        if (!b) {
          const balanceDay = calculateLeaveBalance(
            u,
            t,
            year,
            days,
            worked.get(u.id)
          );
          await tx`
            insert into leave_balance (user_id, leave_type_id, balance_day, year)
            values (${u.id}, ${t.id}, ${balanceDay}, ${year})`;
        } else if (
          t.id.toUpperCase() === 'ANNUAL_LEAVE' &&
          u.hiredDate != null
        ) {
          if (hiredInYear(u, year)) {
            const recalculated = calculateLeaveBalance(
              u,
              t,
              year,
              days,
              worked.get(u.id)
            );
            if (b.balanceDay !== recalculated) {
              await tx`update leave_balance set balance_day = ${recalculated} where id = ${b.id}`;
            }
          }
        } else if (
          ['MATERNITY_LEAVE', 'WORK_RELATED_LEAVE'].includes(t.id.toUpperCase())
        ) {
          if (b.balanceDay !== days)
            await tx`update leave_balance set balance_day = ${days} where id = ${b.id}`;
        }
      }
    }
  };
  if (db) await run(db);
  else await sql.begin(run);
}

// ------------------------------------------------------------------ reading balances

const AVAILABLE_KEYS = [
  'annual_leave',
  'sick_leave',
  'special_leave',
  'work_related_leave',
  'maternity_leave'
];

/**
 * getLeaveBalancesByUser: {id, user (User entity JSON), leaveType: {annual_leave_available, ...} (the entitlements
 * of the current year, as Spring sent them), managers (assigned managers, level 1 first)}. 404 for another company.
 */
export async function getLeaveBalancesByUser(
  p: Principal,
  userId: number,
  db: Db = sql
) {
  const user = await currentCompany.ownUser(p, userId, db);
  const balances = await getLeaveBalances(user.id, getCurrentYear(), db);
  const managers = await getAllManagers(user.id, db);
  const leaveType: Record<string, number> = {};
  for (const k of AVAILABLE_KEYS) leaveType[k + '_available'] = 0.0;
  for (const b of balances) {
    const k = b.leaveTypeId.toLowerCase();
    if (AVAILABLE_KEYS.includes(k)) leaveType[k + '_available'] = b.balanceDay;
  }
  const att = await loadAttExceptions([user.id], db);
  return {
    id: user.id,
    user: userEntityJson(user, att.get(user.id) ?? []),
    leaveType,
    managers
  };
}

/**
 * LeaveBalanceService.getLeaveStatus for any employee: per leave type with a balance in `year`,
 * `<type>_entitlement`, `<type>_taken`, `<type>_available` (lower-case ids), plus `annual_leave_attendance_deduction`.
 * Taken = approved LEAVE requests starting in that year. Special leave is taken from annual leave first; annual
 * leave also loses the attendance deduction (deduct mode only). `excludeId` leaves one request out (HR edits).
 */
export async function leaveStatusOf(
  orgId: string | null,
  employee: { id: number; loginId: string },
  year: number,
  opts: { excludeId?: number | null; db?: Db } = {}
): Promise<Record<string, number>> {
  const db = opts.db ?? sql;
  const balances = await getLeaveBalances(employee.id, year, db);
  const counts = await getCountOfLeavesByLeaveType(
    employee.id,
    year,
    opts.excludeId,
    db
  );
  const response: Record<string, number> = {};

  let annualLeaveBalance = 0.0;
  let specialLeaveBalance = 0.0;
  const annualLeaveTaken = counts['annual_leave'] ?? 0.0;
  const specialLeaveTaken = counts['special_leave'] ?? 0.0;
  const entitlements: Record<string, number> = {};
  for (const b of balances) {
    const t = b.leaveTypeId.toLowerCase();
    entitlements[t] = b.balanceDay;
    if (t === 'annual_leave') annualLeaveBalance = b.balanceDay;
    else if (t === 'special_leave') specialLeaveBalance = b.balanceDay;
  }

  let remainingAnnualLeave = annualLeaveBalance - annualLeaveTaken;
  let specialFromAl = 0.0;
  let specialFromSpecial = 0.0;
  if (specialLeaveTaken > 0 && remainingAnnualLeave > 0) {
    if (specialLeaveTaken <= remainingAnnualLeave) {
      specialFromAl = specialLeaveTaken;
      remainingAnnualLeave -= specialLeaveTaken;
    } else {
      specialFromAl = remainingAnnualLeave;
      specialFromSpecial = specialLeaveTaken - remainingAnnualLeave;
      remainingAnnualLeave = 0.0;
    }
  } else if (specialLeaveTaken > 0) {
    specialFromSpecial = specialLeaveTaken;
  }

  // days the company takes off annual leave for late / missed check-ins (only when its rules say "deduct")
  const annual = balances.find(
    (b) => b.leaveTypeId.toLowerCase() === 'annual_leave'
  );
  const from = annual?.validFrom ?? `${year}-01-01`;
  const to = annual?.validUntil ?? `${year}-12-31`;
  const attendanceDeductionDays = await attendanceDeduction(
    orgId,
    employee.loginId,
    from,
    to,
    db
  );
  remainingAnnualLeave -= attendanceDeductionDays;
  response['annual_leave_attendance_deduction'] = attendanceDeductionDays;

  const finalAnnual = Math.max(0.0, remainingAnnualLeave);
  const finalSpecial = Math.max(0.0, specialLeaveBalance - specialFromSpecial);
  for (const b of balances) {
    const t = b.leaveTypeId.toLowerCase();
    const entitlement = entitlements[t] ?? 0.0;
    response[t + '_entitlement'] = entitlement;
    if (t === 'annual_leave') {
      response[t + '_available'] = finalAnnual;
      response[t + '_taken'] = annualLeaveTaken + specialFromAl;
    } else if (t === 'special_leave') {
      response[t + '_available'] = finalSpecial;
      response[t + '_taken'] = specialFromSpecial;
    } else {
      const taken = counts[t] ?? 0.0;
      response[t + '_taken'] = taken;
      response[t + '_available'] = Math.max(0.0, entitlement - taken);
    }
  }
  return response;
}

/** LeaveBalanceService.getLeaveStatus(year): the signed-in employee's leave status (summary / leave screen). */
export async function getLeaveStatus(
  p: Principal,
  year: number,
  db: Db = sql
): Promise<Record<string, number>> {
  const me = await loadCurrentUser(p, { db });
  return leaveStatusOf(me.organizationId, me, year, { db });
}

// ------------------------------------------------------------------ changing balances

/**
 * updateLeaveBalanceForUser: sets an employee's days per leave type for a year (default: this year), creating
 * missing balances. LeaveArgumentError for negative / null values or a type the company does not offer.
 */
export async function updateLeaveBalanceForUser(
  p: Principal,
  userId: number,
  leaveTypeBalances: Record<string, number | null>,
  year: number | null | undefined
) {
  const user = await currentCompany.ownUser(p, userId);
  const targetYear = year ?? getCurrentYear();
  const orgId = currentCompany.id(p);
  const validIds = (await leaveTypesFor(orgId)).map((t) => t.id);
  for (const [leaveTypeId, value] of Object.entries(leaveTypeBalances)) {
    if (value == null || value < 0) {
      throw new LeaveArgumentError(
        'Leave balance cannot be null or negative for leave type: ' +
          leaveTypeId
      );
    }
    if (!validIds.includes(leaveTypeId)) {
      throw new LeaveArgumentError(
        `Invalid leave type ID: '${leaveTypeId}'. Valid leave type IDs are: ${validIds.join(
          ', '
        )}. ` +
          'You can get all available leave types from GET /leave/leave_types endpoint.'
      );
    }
    const existing = await findBalance(user.id, leaveTypeId, targetYear);
    if (existing)
      await sql`update leave_balance set balance_day = ${value} where id = ${existing.id}`;
    else {
      await sql`
        insert into leave_balance (user_id, leave_type_id, year, balance_day)
        values (${user.id}, ${leaveTypeId}, ${targetYear}, ${value})`;
    }
  }
  return getLeaveBalancesByUser(p, userId);
}

/** updateLeaveBalance: sets this year's balance of a type; LeaveArgumentError when the employee has none. */
async function updateLeaveBalance(
  userId: number,
  leaveTypeId: string,
  balanceDay: number,
  db: Db
): Promise<void> {
  const [t] = await db`select id from leave_type where id = ${leaveTypeId}`;
  if (!t)
    throw new LeaveArgumentError('Leave type ' + leaveTypeId + ' not found');
  const b = await findBalance(userId, leaveTypeId, getCurrentYear(), db);
  if (!b)
    throw new LeaveArgumentError(
      'Leave balance for type ' + leaveTypeId + ' not found for user'
    );
  await db`update leave_balance set balance_day = ${balanceDay} where id = ${b.id}`;
}

/**
 * updateAnnualLeaveBalance(loginIds, days): this year's annual leave for employees of the company (unknown login ids
 * are skipped). Not one transaction, like Spring: employees before a failing one keep their new value.
 */
export async function updateAnnualLeaveBalanceForLoginIds(
  p: Principal,
  loginIds: string[],
  annualLeaveBalance: number
) {
  const out: Awaited<ReturnType<typeof getLeaveBalancesByUser>>[] = [];
  for (const loginId of loginIds) {
    const user = await currentCompany.ownUserByLoginId(p, loginId);
    if (!user) continue;
    await updateLeaveBalance(user.id, 'ANNUAL_LEAVE', annualLeaveBalance, sql);
    out.push(await getLeaveBalancesByUser(p, user.id));
  }
  return out;
}

/** removeLeaveBalance(year): deletes the company's balances of a year; 404 "Leave balance does not exist" when none. */
export async function removeLeaveBalance(
  p: Principal,
  year: number
): Promise<void> {
  const orgId = currentCompany.id(p);
  const rows = await sql`
    delete from leave_balance b using users u
    where u.id = b.user_id and u.organization_id = ${orgId} and b.year = ${year}
    returning b.id`;
  if (rows.length === 0) throw notFound('Leave balance does not exist');
}

// ------------------------------------------------------------------ PUT /admin/leave_balance/update/leave_balance/{userId}

/** employee/dto/UserUpdateInfoDTO (null = leave unchanged, except topikLevel which is always written). */
export interface UserUpdateInfo {
  hiredDate?: string | null;
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
  position?: string | null;
  departmentId?: number | null;
  organizationId?: string | null;
  contractId?: number | null;
  remark?: string | null;
  roles?: string[] | null;
  annualLeaveAvailable?: number | null;
  managerIds?: number[] | null;
  topikLevel?: string | null;
  internalId?: string | null;
  edu?: string | null;
  khmerName?: string | null;
  koreanName?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  workHour?: string | null;
  attendanceExceptions?:
    | {
        startDate?: string | null;
        endDate?: string | null;
        reason?: string | null;
      }[]
    | null;
}

const TOPIK = new Set([
  'LEVEL_1',
  'LEVEL_2',
  'LEVEL_3',
  'LEVEL_4',
  'LEVEL_5',
  'LEVEL_6'
]);
const ROLES = new Set<Role>(['MANAGER_ADMIN', 'HR_ADMIN', 'USER', 'CEO']);
const UNREADABLE = 'The request could not be read. Check the data you sent.';
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Checks the JSON types Jackson would have refused (400 "could not be read"). */
function checkReadable(d: UserUpdateInfo): void {
  const str = (v: unknown) => v == null || typeof v === 'string';
  const int = (v: unknown) =>
    v == null || (typeof v === 'number' && Number.isInteger(v));
  const ok =
    (d.hiredDate == null || isDate(d.hiredDate)) &&
    str(d.fullName) &&
    str(d.email) &&
    str(d.phone) &&
    str(d.position) &&
    str(d.organizationId) &&
    str(d.remark) &&
    str(d.internalId) &&
    str(d.edu) &&
    str(d.khmerName) &&
    str(d.koreanName) &&
    str(d.gender) &&
    str(d.dateOfBirth) &&
    str(d.workHour) &&
    int(d.departmentId) &&
    int(d.contractId) &&
    (d.annualLeaveAvailable == null ||
      typeof d.annualLeaveAvailable === 'number') &&
    (d.topikLevel == null || TOPIK.has(d.topikLevel)) &&
    (d.roles == null ||
      (Array.isArray(d.roles) &&
        d.roles.every((r) => typeof r === 'string'))) &&
    (d.attendanceExceptions == null ||
      (Array.isArray(d.attendanceExceptions) &&
        d.attendanceExceptions.every(
          (a) =>
            a == null ||
            ((a.startDate == null || isDate(a.startDate)) &&
              (a.endDate == null || isDate(a.endDate)) &&
              str(a.reason))
        )));
  if (!ok) throw badRequest(UNREADABLE);
}

/**
 * updateUserInformation: HR edits an employee's profile from the leave-balance screen (hired date, department,
 * contract, names, contact, roles, this year's annual leave, attendance exceptions, work hours), in one transaction.
 * Returns getLeaveBalancesByUser plus `attendanceExceptions`.
 */
/** dto.roles as a role set (null when absent or empty); 'Invalid role: X' for an unknown name. */
function parseRoles(raw: string[] | null | undefined): Set<Role> | null {
  if (!raw || raw.length === 0) return null;
  const roles = new Set<Role>();
  for (const r of raw) {
    const role = r.toUpperCase() as Role;
    if (!ROLES.has(role)) throw new LeaveArgumentError('Invalid role: ' + r);
    roles.add(role);
  }
  return roles;
}

function sameRoles(a: Set<Role>, b: Role[] | null | undefined): boolean {
  const cur = new Set(b ?? []);
  return a.size === cur.size && [...a].every((r) => cur.has(r));
}

export async function updateUserInformation(
  p: Principal,
  userId: number,
  dto: UserUpdateInfo
) {
  checkReadable(dto);
  const orgId = currentCompany.id(p);
  const user = await currentCompany.ownUser(p, userId);
  const me = await loadCurrentUser(p);
  // Changing someone's roles needs roles.manage, and only an HR admin may give or take HR_ADMIN (Spring let
  // leave.policy alone do it here). Sending the roles the person already has changes nothing and needs nothing.
  const newRoles = parseRoles(dto.roles);
  if (newRoles && !sameRoles(newRoles, user.roles)) {
    await requireCanSetBaseRoles(
      p,
      [user.loginId],
      [...new Set([...newRoles, ...user.roles])]
    );
  }
  await sql.begin(async (tx) => {
    const set: Record<string, unknown> = {
      updatedBy: me.id,
      updateAt: todayLocal()
    };
    if (dto.hiredDate != null) set.hiredDate = dto.hiredDate;
    if (dto.departmentId != null) {
      const [d] =
        await tx`select id from department where id = ${dto.departmentId} and organization_id = ${orgId}`;
      if (!d)
        throw new LeaveArgumentError(
          'Department with ID ' + dto.departmentId + ' not found'
        );
      set.departmentId = d.id;
    }
    // organizationId: a user can never be moved to another company; the own company changes nothing
    if (dto.contractId != null) {
      const [c] =
        await tx`select id from contract where id = ${dto.contractId} and org_id = ${orgId}`;
      if (!c)
        throw new LeaveArgumentError(
          'Contract with ID ' + dto.contractId + ' not found'
        );
      set.contractId = c.id;
    }
    if (dto.remark != null) set.remark = dto.remark;
    set.topikLevel = dto.topikLevel ?? null;
    if (dto.fullName != null) {
      const fullName = dto.fullName.trim();
      if (fullName === '')
        throw new LeaveArgumentError('Full name is required.');
      set.fullName = fullName;
      set.name = fullName;
    }
    if (dto.phone != null) set.phone = dto.phone.trim();
    if (dto.position != null) set.position = dto.position.trim();
    if (dto.email != null) {
      const email = dto.email.trim();
      if (email !== '' && !EMAIL.test(email))
        throw new LeaveArgumentError('Email address is not valid.');
      set.email = email === '' ? null : email;
      // sign-in codes and temporary passwords go to the login account's email: keep it in step
      await tx`update auth_account set email = ${
        set.email as string | null
      } where user_id = ${user.loginId} and org_id = ${orgId}`;
    }
    if (dto.internalId != null) set.internalId = dto.internalId;
    if (dto.edu != null) set.edu = dto.edu;
    if (dto.khmerName != null) set.khmerName = dto.khmerName;
    if (dto.koreanName != null) set.koreanName = dto.koreanName;
    if (dto.gender != null) set.gender = dto.gender;
    if (dto.dateOfBirth != null) set.dateOfBirth = dto.dateOfBirth;
    if (dto.workHour != null) {
      const parts = dto.workHour.split('-');
      if (parts.length < 2) throw new Error('workHour has no end time');
      await tx`
        update users set default_work_hour_set_id = (
          select h.id from seting_hours h
          where h.start_work_time = ${parts[0]} and h.end_work_time = ${parts[1]} and h.org_id = ${orgId}
          order by h.id limit 1)
        where id = ${user.id}`;
    }

    if (newRoles) await setUserRoles(user.id, newRoles, tx);

    if (dto.annualLeaveAvailable != null)
      await updateLeaveBalance(
        user.id,
        'ANNUAL_LEAVE',
        dto.annualLeaveAvailable,
        tx
      );

    // Spring failed the whole update on a missing list; here a missing list leaves the exceptions unchanged
    if (dto.attendanceExceptions != null) {
      await tx`delete from att_except where user_id = ${user.id}`;
      for (const a of dto.attendanceExceptions) {
        if (
          a &&
          a.startDate &&
          a.endDate &&
          a.reason != null &&
          a.reason.trim() !== ''
        ) {
          await tx`
            insert into att_except (user_id, start_date, end_date, reason)
            values (${user.id}, ${a.startDate}::date, ${a.endDate}::date, ${a.reason})`;
        }
      }
    }

    await tx`update users set ${tx(
      set,
      ...(Object.keys(set) as never[])
    )} where id = ${user.id}`;
  });

  const response: Record<string, unknown> = await getLeaveBalancesByUser(
    p,
    userId
  );
  const att = await loadAttExceptions([user.id]);
  response.attendanceExceptions = att.get(user.id) ?? [];
  return response;
}
