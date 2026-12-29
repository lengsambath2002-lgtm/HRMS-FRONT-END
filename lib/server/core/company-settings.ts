import 'server-only';
import { randomUUID } from 'crypto';
import { sql, type Db } from '../db';
import { badRequest } from '../http';
import { hourSetJsonSql, type HourSetJson } from './user-model';

/**
 * Port of common/tenant/CompanySettings: per-company settings other services read for a given company:
 * the leave types it offers (with days) and its default work hours. Takes the company as a parameter,
 * so it also works outside a signed-in request (cron).
 */

export const DEFAULT_START = '08:00';
export const DEFAULT_END = '17:00';

/** LeaveType entity JSON. orgId is null for the standard types every company has. */
export interface LeaveType {
  id: string;
  name: string;
  defaultBalanceDay: number;
  description: string;
  orgId: string | null;
}

interface CompanyLeaveType {
  id: number;
  orgId: string;
  leaveTypeId: string;
  defaultBalanceDay: number;
  enabled: boolean;
}

/** CompanySettings.orgOf(user) */
export const orgOf = (
  user: { organizationId: string | null } | null | undefined
) => user?.organizationId ?? null;

const javaCompare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** standard types first, then by name */
const byStandardThenName = (a: LeaveType, b: LeaveType) =>
  (a.orgId != null ? 1 : 0) - (b.orgId != null ? 1 : 0) ||
  javaCompare(a.name, b.name);

/** Standard types and the company's own; never another company's. */
async function visibleTypes(
  orgId: string | null,
  db: Db
): Promise<LeaveType[]> {
  const rows = await db`
    select id, name, default_balance_day, description, org_id from leave_type
    where org_id is null or org_id = ${orgId}`;
  return (rows as unknown as LeaveType[]).sort(byStandardThenName);
}

async function ownLeaveSettings(
  orgId: string | null,
  db: Db
): Promise<Map<string, CompanyLeaveType>> {
  const rows = orgId
    ? await db`select id, org_id, leave_type_id, default_balance_day, enabled from company_leave_type where org_id = ${orgId} order by id`
    : [];
  const m = new Map<string, CompanyLeaveType>();
  for (const r of rows as unknown as CompanyLeaveType[])
    if (!m.has(r.leaveTypeId)) m.set(r.leaveTypeId, r);
  return m;
}

/** The leave types a company offers (all types unless the company turned some off). */
export async function leaveTypesFor(
  orgId: string | null,
  db: Db = sql
): Promise<LeaveType[]> {
  const own = await ownLeaveSettings(orgId, db);
  return (await visibleTypes(orgId, db)).filter(
    (t) => !own.has(t.id) || own.get(t.id)!.enabled
  );
}

/** Days a year a new employee gets for this type: the company's own value, else the type's default. */
export async function defaultDays(
  orgId: string | null,
  type: Pick<LeaveType, 'id' | 'defaultBalanceDay'>,
  db: Db = sql
): Promise<number> {
  const [c] = await db`
    select default_balance_day from company_leave_type
    where org_id = ${orgId} and leave_type_id = ${type.id} order by id limit 1`;
  return c ? c.defaultBalanceDay : type.defaultBalanceDay ?? 0.0;
}

/** Copies of the company's leave types showing the company's own days (orgId null, never saved). */
export async function leaveTypesWithCompanyDays(
  orgId: string | null,
  db: Db = sql
): Promise<LeaveType[]> {
  const own = await ownLeaveSettings(orgId, db);
  return (await leaveTypesFor(orgId, db)).map((t) => ({
    id: t.id,
    name: t.name,
    defaultBalanceDay: own.has(t.id)
      ? own.get(t.id)!.defaultBalanceDay
      : t.defaultBalanceDay,
    description: t.description,
    orgId: null
  }));
}

/** Every leave type with the company's setting (settings screen). */
export async function leaveSettings(orgId: string, db: Db = sql) {
  const own = await ownLeaveSettings(orgId, db);
  return (await visibleTypes(orgId, db)).map((t) => {
    const c = own.get(t.id);
    return {
      id: t.id,
      name: t.name,
      description: t.description,
      standardDays: t.defaultBalanceDay,
      defaultBalanceDay: c ? c.defaultBalanceDay : t.defaultBalanceDay,
      enabled: c == null || c.enabled,
      custom: t.orgId != null
    };
  });
}

async function visibleType(
  orgId: string,
  leaveTypeId: string,
  db: Db
): Promise<LeaveType> {
  const [t] = await db`
    select id, name, default_balance_day, description, org_id from leave_type
    where id = ${leaveTypeId} and (org_id is null or org_id = ${orgId})`;
  if (!t) throw badRequest('Unknown leave type: ' + leaveTypeId);
  return t as unknown as LeaveType;
}

/** Saves the company's days and/or on/off for a leave type (400 on unknown type or days outside 0..366). */
export async function saveLeaveSetting(
  orgId: string,
  leaveTypeId: string,
  days: number | null | undefined,
  enabled: boolean | null | undefined,
  db: Db = sql
): Promise<void> {
  const type = await visibleType(orgId, leaveTypeId, db);
  if (days != null && (days < 0 || days > 366))
    throw badRequest('Days must be between 0 and 366.');
  const [row] = await db`
    select id, default_balance_day, enabled from company_leave_type
    where org_id = ${orgId} and leave_type_id = ${leaveTypeId} order by id limit 1`;
  if (row) {
    await db`
      update company_leave_type
      set default_balance_day = ${days ?? row.defaultBalanceDay}, enabled = ${
        enabled ?? row.enabled
      }
      where id = ${row.id}`;
  } else {
    // new CompanyLeaveType(): enabled defaults to true
    await db`
      insert into company_leave_type (org_id, leave_type_id, default_balance_day, enabled)
      values (${orgId}, ${leaveTypeId}, ${
        days ?? type.defaultBalanceDay ?? 0.0
      }, ${enabled ?? true})`;
  }
}

/** The company's hour set with this id (HourSet JSON), or null. */
export async function ownHourSet(
  orgId: string,
  hourSetId: number | null | undefined,
  db: Db = sql
): Promise<HourSetJson | null> {
  if (hourSetId == null) return null;
  const [r] = await db`
    select ${hourSetJsonSql(
      db
    )} as j from seting_hours h left join work_hour_set w on w.id = h.work_hour_set_id
    where h.id = ${hourSetId} and h.org_id = ${orgId}`;
  return (r?.j as HourSetJson) ?? null;
}

/**
 * The company's default work hours: the schedule chosen in company settings, else its first hour set;
 * a company with none gets a full-time 08:00-17:00 schedule created.
 */
export async function defaultHourSet(
  orgId: string | null,
  db: Db = sql
): Promise<HourSetJson> {
  if (orgId == null) throw badRequest('The employee has no company.');
  const [org] =
    await db`select default_hour_set_id from organization where id = ${orgId}`;
  const chosen = await ownHourSet(orgId, org?.defaultHourSetId ?? null, db);
  if (chosen) return chosen;
  const [first] = await db`
    select ${hourSetJsonSql(
      db
    )} as j from seting_hours h left join work_hour_set w on w.id = h.work_hour_set_id
    where h.org_id = ${orgId} order by h.id asc limit 1`;
  if (first) return first.j as HourSetJson;
  return createDefaultSchedule(orgId, db);
}

/** Adds an 08:00-17:00 hour set in the company's (first, or new) FULL_TIME schedule. */
export async function createDefaultSchedule(
  orgId: string,
  db: Db = sql
): Promise<HourSetJson> {
  let [w] =
    await db`select id from work_hour_set where org_id = ${orgId} and work_type = 'FULL_TIME' order by id asc limit 1`;
  if (!w)
    [w] =
      await db`insert into work_hour_set (work_type, org_id) values ('FULL_TIME', ${orgId}) returning id`;
  const [h] = await db`
    insert into seting_hours (start_work_time, end_work_time, org_id, work_hour_set_id)
    values (${DEFAULT_START}, ${DEFAULT_END}, ${orgId}, ${w.id}) returning id`;
  return (await ownHourSet(orgId, h.id, db))!;
}

/** Adds a leave type of the company's own (e.g. "Study leave"). */
export async function createLeaveType(
  orgId: string,
  name: string | null | undefined,
  description: string | null | undefined,
  days: number | null | undefined,
  db: Db = sql
): Promise<void> {
  const n = (name ?? '').trim();
  if (n === '') throw badRequest('Give the leave type a name.');
  if (n.length > 80) throw badRequest('The name is too long.');
  if (days == null || days < 0 || days > 366)
    throw badRequest('Days must be between 0 and 366.');
  const [dup] = await db`
    select 1 from leave_type where (org_id is null or org_id = ${orgId}) and lower(name) = lower(${n}) limit 1`;
  if (dup) throw badRequest(`There is already a leave type called ${n}.`);
  const id =
    'C_' + randomUUID().replace(/-/g, '').substring(0, 12).toUpperCase();
  await db`
    insert into leave_type (id, name, default_balance_day, description, org_id)
    values (${id}, ${n}, ${days}, ${
      description == null ? '' : description.trim()
    }, ${orgId})`;
}

/** Renames / describes a type the company added (standard types keep their names). */
export async function updateLeaveTypeDetails(
  orgId: string,
  leaveTypeId: string,
  name: string | null | undefined,
  description: string | null | undefined,
  db: Db = sql
): Promise<void> {
  if (name == null && description == null) return;
  const t = await visibleType(orgId, leaveTypeId, db);
  if (t.orgId == null) {
    throw badRequest(
      'Standard leave types cannot be renamed. Switch it off and add your own instead.'
    );
  }
  let newName = t.name;
  if (name != null) {
    const n = name.trim();
    if (n === '' || n.length > 80)
      throw badRequest('Give the leave type a name (up to 80 characters).');
    const [dup] = await db`
      select 1 from leave_type
      where (org_id is null or org_id = ${orgId}) and id <> ${leaveTypeId} and lower(name) = lower(${n}) limit 1`;
    if (dup) throw badRequest(`There is already a leave type called ${n}.`);
    newName = n;
  }
  const newDesc = description != null ? description.trim() : t.description;
  await db`update leave_type set name = ${newName}, description = ${newDesc} where id = ${leaveTypeId} and org_id = ${orgId}`;
}

/** Deletes a type the company added, as long as nothing uses it (`uses` = balances + requests). */
export async function deleteLeaveType(
  orgId: string,
  leaveTypeId: string,
  uses: number,
  db: Db = sql
): Promise<void> {
  const t = await visibleType(orgId, leaveTypeId, db);
  if (t.orgId == null)
    throw badRequest(
      'Standard leave types cannot be deleted. Switch it off instead.'
    );
  if (uses > 0)
    throw badRequest(
      `${t.name} is used by ${uses} balance or leave records. Switch it off instead.`
    );
  await db`delete from company_leave_type where org_id = ${orgId} and leave_type_id = ${leaveTypeId}`;
  await db`delete from leave_type where id = ${leaveTypeId} and org_id = ${orgId}`;
}
