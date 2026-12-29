import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { ApiError, badRequest } from '../http';
import { nowLocal, todayLocal } from '../time';
import {
  formatDecimalHoursToHoursAndMinutes,
  formatHoursAndMinutes
} from '../core/duration-format-utils';
import { id as companyId } from '../core/current-company';
import { pick, types } from './job-type-service';

/**
 * Port of overtime/service/OvertimeBalanceService. overtime_balance stores only the monthly limit (and the
 * period HR generated); hours used and sessions are counted from APPROVED OVERTIME form_request rows.
 */

export interface OvertimeBalanceRow {
  id: number;
  userId: number;
  loginId: string;
  jobType: string;
  year: number;
  month: number;
  monthlyLimitHours: number;
  validFrom: string | null;
  validUntil: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** OvertimeBalanceResponseDto (Jackson field order). */
export interface OvertimeBalanceResponseDto {
  id: number;
  userId: number;
  loginId: string | null;
  jobType: string;
  year: number;
  month: number;
  hoursUsed: number;
  hoursUsedFormatted: string;
  sessionCount: number;
  monthlyLimitHours: number;
  monthlyLimitHoursFormatted: string;
  remainingHours: number;
  remainingHoursFormatted: string;
  fullName: string | null;
  validFrom: string;
  validUntil: string;
}

// ------------------------------------------------------------------ date helpers (yyyy-MM-dd)

const pad = (n: number) => String(n).padStart(2, '0');
export const firstDayOf = (year: number, month: number) =>
  `${year}-${pad(month)}-01`;
export function lastDayOf(year: number, month: number) {
  const d = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad(month)}-${pad(d)}`;
}
const ymOf = (date: string) => ({
  y: Number(date.substring(0, 4)),
  m: Number(date.substring(5, 7))
});

const BALANCE_COLUMNS = (db: Db) =>
  db`b.id, b.user_id, b.login_id, b.job_type, b.year, b.month, b.monthly_limit_hours, b.valid_from, b.valid_until, b.created_at, b.updated_at`;

// ------------------------------------------------------------------ lookups

/** findByUserAndYearAndMonth: the user's record for a month, or null. */
export async function findByUserAndYearAndMonth(
  userId: number,
  year: number,
  month: number,
  db: Db = sql
): Promise<OvertimeBalanceRow | null> {
  const [r] = await db`
    select ${BALANCE_COLUMNS(db)} from overtime_balance b
    where b.user_id = ${userId} and b.year = ${year} and b.month = ${month}`;
  return (r as unknown as OvertimeBalanceRow) ?? null;
}

/**
 * The DTO for one user and month, counting APPROVED overtime inside the record's period (the whole month unless
 * HR generated a shorter period). Null when the month has no record (Java getOvertimeBalanceByUserAndMonthYear).
 */
export async function getOvertimeBalanceForUser(
  user: { id: number; loginId: string | null; fullName: string | null },
  month: number,
  year: number,
  db: Db = sql
): Promise<OvertimeBalanceResponseDto | null> {
  const rows = await balancesWithUsage(
    db`b.user_id = ${user.id} and b.year = ${year} and b.month = ${month}`,
    db
  );
  const r = rows[0];
  return r ? toDto(r, user, year, month) : null;
}

/** GET /summary/overtime_balance (UserSummaryController / MeOverviewService): the signed-in user's month, or null. */
export async function getOvertimeBalanceByMonthYear(
  p: Principal,
  month: number,
  year: number
) {
  if (p.userId == null) return null;
  const [u] =
    await sql`select id, login_id, full_name from users where id = ${p.userId} and organization_id = ${p.orgId}`;
  if (!u) return null;
  return getOvertimeBalanceForUser(u as any, month, year);
}

interface UsageRow extends OvertimeBalanceRow {
  uLoginId: string | null;
  uFullName: string | null;
  usedMinutes: number;
  sessions: number;
}

async function balancesWithUsage(where: unknown, db: Db): Promise<UsageRow[]> {
  const rows = await db`
    select ${BALANCE_COLUMNS(
      db
    )}, u.login_id as u_login_id, u.full_name as u_full_name,
           coalesce(x.minutes, 0)::int as used_minutes, coalesce(x.sessions, 0)::int as sessions
    from overtime_balance b
    join users u on u.id = b.user_id
    left join lateral (
      select sum(coalesce(fr.minutes, (extract(epoch from (fr.end_time - fr.start_time)) / 60)::int, 0)) as minutes,
             count(*) as sessions
      from form_request fr
      where fr.user_id = b.user_id and fr.form_kind = 'OVERTIME' and fr.status = 'APPROVED'
        and fr.start_date between coalesce(b.valid_from, make_date(b.year, b.month, 1))
                              and coalesce(b.valid_until, (make_date(b.year, b.month, 1) + interval '1 month - 1 day')::date)
    ) x on true
    where ${where as any}
    order by u.id`;
  return rows as unknown as UsageRow[];
}

function toDto(
  r: UsageRow,
  user: { id: number; loginId: string | null; fullName: string | null },
  year: number,
  month: number
): OvertimeBalanceResponseDto {
  const totalMinutes = Number(r.usedMinutes);
  const hoursUsed = totalMinutes > 0 ? totalMinutes / 60.0 : 0.0;
  const hoursUsedFormatted = formatHoursAndMinutes(
    totalMinutes > 0 ? totalMinutes : 0
  );
  const limit = Number(r.monthlyLimitHours);
  const remainingHours = Math.max(0.0, limit - hoursUsed);
  return {
    id: r.id,
    userId: user.id,
    loginId: user.loginId,
    jobType: r.jobType,
    year,
    month,
    hoursUsed,
    hoursUsedFormatted,
    sessionCount: Number(r.sessions),
    monthlyLimitHours: limit,
    monthlyLimitHoursFormatted: formatDecimalHoursToHoursAndMinutes(limit),
    remainingHours,
    remainingHoursFormatted:
      formatDecimalHoursToHoursAndMinutes(remainingHours),
    fullName:
      user.fullName == null || user.fullName.trim() === ''
        ? user.loginId
        : user.fullName,
    validFrom: r.validFrom ?? firstDayOf(year, month),
    validUntil: r.validUntil ?? lastDayOf(year, month)
  };
}

// ------------------------------------------------------------------ admin (OvertimeBalanceController)

interface CompanyUser {
  id: number;
  loginId: string;
  fullName: string | null;
  jobType: string | null;
  activeStatus: string | null;
  organizationId: string;
}

async function companyUsers(orgId: string, db: Db): Promise<CompanyUser[]> {
  const rows = await db`
    select id, login_id, full_name, job_type, active_status, organization_id
    from users where organization_id = ${orgId} order by id`;
  return rows as unknown as CompanyUser[];
}

/** GET /admin/overtime_balance/users?month&year: every user of the company that has a record that month. */
export async function getAllUsersOvertimeBalanceByMonthYear(
  p: Principal,
  month: number,
  year: number
) {
  const orgId = companyId(p);
  const rows = await balancesWithUsage(
    sql`u.organization_id = ${orgId} and b.year = ${year} and b.month = ${month}`,
    sql
  );
  return rows.map((r) =>
    toDto(
      r,
      { id: r.userId, loginId: r.uLoginId, fullName: r.uFullName },
      year,
      month
    )
  );
}

export interface InitializeOvertimeBalanceRequest {
  year?: number | null;
  month?: number | null;
  swMonthlyLimitHours?: number | null;
  nonSwMonthlyLimitHours?: number | null;
  limitsByJobType?: Record<string, number> | null;
  startDate?: string | null;
  endDate?: string | null;
}

/** POST /admin/overtime_balance/initialize: number of records created. */
export async function initializeOvertimeBalance(
  p: Principal,
  request: InitializeOvertimeBalanceRequest | null
) {
  if (request == null) throw badRequest('year is required');
  if (request.startDate != null || request.endDate != null)
    return initializePeriod(p, request);
  if (request.year == null) throw badRequest('year is required');
  const year = request.year;
  const monthParam = request.month ?? null;
  if (monthParam != null && (monthParam < 1 || monthParam > 12))
    throw badRequest('month must be between 1 and 12');

  // Limits chosen for this start, by job type code (the old SW / NON_SW fields still work).
  const overrides = new Map<string, number>(
    Object.entries(request.limitsByJobType ?? {})
  );
  if (request.swMonthlyLimitHours != null && !overrides.has('SW'))
    overrides.set('SW', request.swMonthlyLimitHours);
  if (request.nonSwMonthlyLimitHours != null && !overrides.has('NON_SW'))
    overrides.set('NON_SW', request.nonSwMonthlyLimitHours);

  const orgId = companyId(p);
  return sql.begin(async (tx) => {
    const users = await companyUsers(orgId, tx);
    if (users.length === 0) return 0;
    const all = await types(orgId, tx);
    const now = nowLocal();
    const startMonth = monthParam ?? 1;
    const endMonth = monthParam ?? 12;
    let created = 0;
    for (const user of users) {
      const type = pick(all, user.jobType);
      const override = overrides.get(type.code);
      if (override != null && override < 0)
        throw badRequest('Limits cannot be negative.');
      const limit = override != null ? override : type.monthlyLimitHours;
      for (let month = startMonth; month <= endMonth; month++) {
        const res = await tx`
          insert into overtime_balance (user_id, login_id, job_type, year, month, monthly_limit_hours, created_at, updated_at)
          values (${user.id}, ${user.loginId}, ${type.code}, ${year}, ${month}, ${limit}, ${now}, ${now})
          on conflict (user_id, year, month) do nothing`;
        created += res.count;
      }
    }
    return created;
  });
}

/**
 * Generate balances for a period: each month the period touches gets its own record with the job type's monthly
 * limit (or the override), valid only for the days of the month inside the period. Months already started keep
 * their limit; their dates are set to the period.
 */
async function initializePeriod(
  p: Principal,
  request: InitializeOvertimeBalanceRequest
) {
  const from = request.startDate ?? null;
  const until = request.endDate ?? null;
  if (from == null || until == null)
    throw badRequest('Choose both a start date and an end date.');
  if (until < from)
    throw badRequest('The end date must be on or after the start date.');
  const f = ymOf(from);
  const u = ymOf(until);
  const monthIndex = (y: number, m: number) => y * 12 + (m - 1);
  if (monthIndex(f.y, f.m) + 23 < monthIndex(u.y, u.m))
    throw badRequest('A period can be at most 24 months.');

  const overrides = new Map<string, number>(
    Object.entries(request.limitsByJobType ?? {})
  );
  const orgId = companyId(p);
  return sql.begin(async (tx) => {
    const all = await types(orgId, tx);
    const users = await companyUsers(orgId, tx);
    const now = nowLocal();
    let created = 0;
    for (const user of users) {
      const type = pick(all, user.jobType);
      const override = overrides.get(type.code);
      if (override != null && override < 0)
        throw badRequest('Limits cannot be negative.');
      const limit = override != null ? override : type.monthlyLimitHours;
      for (let i = monthIndex(f.y, f.m); i <= monthIndex(u.y, u.m); i++) {
        const y = Math.floor(i / 12);
        const m = (i % 12) + 1;
        const first = firstDayOf(y, m);
        const last = lastDayOf(y, m);
        const vf = from > first ? from : first;
        const vu = until < last ? until : last;
        const existing = await findByUserAndYearAndMonth(user.id, y, m, tx);
        if (existing) {
          await tx`update overtime_balance set valid_from = ${vf}, valid_until = ${vu}, updated_at = ${now} where id = ${existing.id}`;
        } else {
          await tx`
            insert into overtime_balance (user_id, login_id, job_type, year, month, monthly_limit_hours, valid_from, valid_until, created_at, updated_at)
            values (${user.id}, ${user.loginId}, ${type.code}, ${y}, ${m}, ${limit}, ${vf}, ${vu}, ${now}, ${now})`;
          created++;
        }
      }
    }
    return created;
  });
}

export interface UpdateOvertimeBalanceRequest {
  month?: number | null;
  year?: number | null;
  monthlyLimitHours?: number | null;
}

/** PUT /admin/overtime_balance/user/{loginId}: sets the month's limit (creates the record when missing). */
export async function updateOvertimeBalance(
  p: Principal,
  loginId: string,
  request: UpdateOvertimeBalanceRequest
) {
  if (request?.month == null || request?.year == null)
    throw badRequest('month and year are required');
  if (request.month < 1 || request.month > 12)
    throw badRequest('month must be between 1 and 12');
  const orgId = companyId(p);
  const [user] = (await sql`
    select id, login_id, full_name, job_type, active_status, organization_id
    from users where organization_id = ${orgId} and login_id = ${loginId} order by id limit 1`) as unknown as CompanyUser[];
  if (!user) throw new ApiError(404, 'User not found for loginId: ' + loginId);

  const { year, month } = request as { year: number; month: number };
  const now = nowLocal();
  await sql.begin(async (tx) => {
    const existing = await findByUserAndYearAndMonth(user.id, year, month, tx);
    if (existing) {
      if (request.monthlyLimitHours != null) {
        await tx`update overtime_balance set monthly_limit_hours = ${request.monthlyLimitHours}, updated_at = ${now} where id = ${existing.id}`;
      } else {
        await tx`update overtime_balance set updated_at = ${now} where id = ${existing.id}`;
      }
    } else {
      const type = pick(await types(orgId, tx), user.jobType);
      const limit =
        request.monthlyLimitHours != null
          ? request.monthlyLimitHours
          : type.monthlyLimitHours;
      await tx`
        insert into overtime_balance (user_id, login_id, job_type, year, month, monthly_limit_hours, created_at, updated_at)
        values (${user.id}, ${user.loginId}, ${type.code}, ${year}, ${month}, ${limit}, ${now}, ${now})`;
    }
  });
  return getOvertimeBalanceForUser(user, month, year);
}

/** GET /admin/overtime_balance/missing: active employees with no record in a month that has been started. */
export async function missing(p: Principal, year: number, month: number) {
  const orgId = companyId(p);
  const have = await sql`
    select b.user_id from overtime_balance b join users u on u.id = b.user_id
    where u.organization_id = ${orgId} and b.year = ${year} and b.month = ${month}`;
  const started = have.length > 0;
  const ids = new Set(have.map((r) => Number(r.userId)));
  const names = !started
    ? []
    : (await companyUsers(orgId, sql))
        .filter((u) => u.activeStatus !== 'N' && !ids.has(u.id))
        .map((u) =>
          u.fullName == null || u.fullName.trim() === ''
            ? u.loginId
            : u.fullName
        )
        .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { started, missing: names };
}

/** DELETE /admin/overtime_balance/{year}/{month}: the company's records of that month (to start it again). */
export async function deleteMonth(p: Principal, year: number, month: number) {
  const orgId = companyId(p);
  const rows = await sql`
    delete from overtime_balance b using users u
    where u.id = b.user_id and u.organization_id = ${orgId} and b.year = ${year} and b.month = ${month}
    returning b.id`;
  if (rows.length === 0)
    throw new ApiError(404, 'That month has not been started.');
  return { deleted: rows.length };
}

// ------------------------------------------------------------------ used by other modules

/**
 * addApprovedOvertime: when an overtime request is finally approved, make sure the month has a record (to keep its
 * monthly limit). Used minutes are never stored.
 */
export async function addApprovedOvertime(
  user: {
    id: number;
    loginId: string | null;
    organizationId: string | null;
    jobType: string | null;
  },
  overtimeDate: string,
  db: Db = sql
): Promise<void> {
  const { y, m } = ymOf(overtimeDate);
  if (await findByUserAndYearAndMonth(user.id, y, m, db)) return;
  const type = pick(await types(user.organizationId, db), user.jobType);
  const now = nowLocal();
  await db`
    insert into overtime_balance (user_id, login_id, job_type, year, month, monthly_limit_hours, created_at, updated_at)
    values (${user.id}, ${user.loginId ?? ''}, ${type.code}, ${y}, ${m}, ${
      type.monthlyLimitHours
    }, ${now}, ${now})
    on conflict (user_id, year, month) do nothing`;
}

/**
 * addToStartedMonths (EmployeeService on create): a new employee joins every month of this year, from this month
 * on, that the company has already started, with their job type's limit and the colleagues' period dates.
 */
export async function addToStartedMonths(
  user: {
    id: number;
    loginId: string | null;
    organizationId: string | null;
    jobType: string | null;
  },
  db: Db = sql
): Promise<number> {
  if (!user?.organizationId) return 0;
  const orgId = user.organizationId;
  const { y, m } = ymOf(todayLocal());
  const type = pick(await types(orgId, db), user.jobType);
  let added = 0;
  for (let month = m; month <= 12; month++) {
    const [sample] = await db`
      select b.valid_from, b.valid_until from overtime_balance b join users u on u.id = b.user_id
      where u.organization_id = ${orgId} and b.year = ${y} and b.month = ${month}
      order by b.id limit 1`;
    if (!sample) continue;
    if (await findByUserAndYearAndMonth(user.id, y, month, db)) continue;
    const now = nowLocal();
    await db`
      insert into overtime_balance (user_id, login_id, job_type, year, month, monthly_limit_hours, valid_from, valid_until, created_at, updated_at)
      values (${user.id}, ${user.loginId ?? ''}, ${
        type.code
      }, ${y}, ${month}, ${type.monthlyLimitHours},
              ${sample.validFrom ?? null}, ${
                sample.validUntil ?? null
              }, ${now}, ${now})`;
    added++;
  }
  return added;
}
