import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { id as companyId } from '../core/current-company';
import { requirePermission } from '../core/role-service';
import { IllegalArgument } from './hour-set-service';

/** Port of MonthWorkingDaysService: working days per month, per company (22 when not set). */
const DEFAULT_WORKING_DAYS = 22;

export interface MonthWorkingDaysDto {
  id: number;
  year: number;
  month: number;
  workingDays: number;
}

const toDto = (e: any): MonthWorkingDaysDto => ({
  id: e.id,
  year: e.year,
  month: e.month,
  workingDays: e.workingDays
});

/** Working days of one company's month (22 when the company has not set it). For salary / overtime. */
export async function getWorkingDaysForMonth(
  orgId: string,
  year: number,
  month: number,
  db: Db = sql
): Promise<number> {
  const [r] =
    await db`select working_days from month_working_days where org_id = ${orgId} and year = ${year} and month = ${month}`;
  return r ? (r.workingDays as number) : DEFAULT_WORKING_DAYS;
}

export async function getByYear(
  p: Principal,
  year: number
): Promise<MonthWorkingDaysDto[]> {
  const rows = await sql`
    select id, year, month, working_days from month_working_days where org_id = ${companyId(
      p
    )} and year = ${year}
    order by month asc`;
  return rows.map(toDto);
}

async function upsert(
  orgId: string,
  year: number,
  month: number,
  workingDays: number,
  db: Db
): Promise<MonthWorkingDaysDto> {
  if (workingDays < 1 || workingDays > 31)
    throw new IllegalArgument('Working days must be between 1 and 31');
  const [existing] =
    await db`select id from month_working_days where org_id = ${orgId} and year = ${year} and month = ${month}`;
  const [row] = existing
    ? await db`update month_working_days set working_days = ${workingDays} where id = ${existing.id}
               returning id, year, month, working_days`
    : await db`insert into month_working_days (year, month, working_days, org_id)
               values (${year}, ${month}, ${workingDays}, ${orgId}) returning id, year, month, working_days`;
  return toDto(row);
}

export async function createOrUpdate(
  p: Principal,
  year: number,
  month: number,
  workingDays: number
): Promise<MonthWorkingDaysDto> {
  await requirePermission(p, 'settings.manage');
  const orgId = companyId(p);
  return sql.begin((tx) => upsert(orgId, year, month, workingDays, tx));
}

export interface MonthWorkingDaysItemDto {
  month: number | null;
  workingDays: number | null;
}

export async function createOrUpdateBatch(
  p: Principal,
  year: number,
  months: MonthWorkingDaysItemDto[] | null
) {
  await requirePermission(p, 'settings.manage');
  if (months == null || months.length === 0)
    throw new IllegalArgument('At least one month entry is required');
  const orgId = companyId(p);
  return sql.begin(async (tx) => {
    const out: MonthWorkingDaysDto[] = [];
    for (const item of months) {
      if (item.month == null || item.workingDays == null) continue;
      out.push(await upsert(orgId, year, item.month, item.workingDays, tx));
    }
    return out;
  });
}

export async function deleteMonth(
  p: Principal,
  year: number,
  month: number
): Promise<void> {
  await requirePermission(p, 'settings.manage');
  await sql`delete from month_working_days where org_id = ${companyId(
    p
  )} and year = ${year} and month = ${month}`;
}
