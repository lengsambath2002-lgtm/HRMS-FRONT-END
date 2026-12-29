import 'server-only';
import { randomUUID } from 'crypto';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { ApiError, badRequest, serverError } from '../http';
import { todayLocal } from '../time';
import { requirePermission } from '../core/role-service';
import { id as companyId, ownUser } from '../core/current-company';

/**
 * Port of overtime/service/JobTypeService: each company's job types and their overtime rules (monthly limit,
 * weekend/holiday maximum). A company starts with SW and NON_SW and can change, add or remove types.
 */

export const PERM = 'overtime.policy';

export interface CompanyJobType {
  id: number | null;
  orgId: string | null;
  code: string;
  name: string;
  monthlyLimitHours: number;
  weekendMaxHours: number;
  isDefault: boolean;
  sortOrder: number | null;
}

const jobTypeNotFound = () => new ApiError(404, 'Job type not found.');

// ------------------------------------------------------------------ lookups used by overtime rules

/** The company's job types (sort order, id), creating the two standard ones the first time. */
export async function types(
  orgId: string | null,
  db: Db = sql
): Promise<CompanyJobType[]> {
  if (orgId == null) return [];
  let list = await load(orgId, db);
  if (list.length > 0) return list;
  await db`
    insert into company_job_type (org_id, code, name, monthly_limit_hours, weekend_max_hours, is_default, sort_order)
    values (${orgId}, 'SW', 'Software engineer', 40, 6, false, 1),
           (${orgId}, 'NON_SW', 'Non-software staff', 12, 5, true, 2)
    on conflict (org_id, code) do nothing`;
  list = await load(orgId, db);
  return list;
}

async function load(orgId: string, db: Db): Promise<CompanyJobType[]> {
  const rows = await db`
    select id, org_id, code, name, monthly_limit_hours, weekend_max_hours, is_default, sort_order
    from company_job_type where org_id = ${orgId}
    order by sort_order asc nulls last, id asc`;
  return rows as unknown as CompanyJobType[];
}

/** The type with this code from an already loaded list, else the default type (else the first). */
export function pick(
  list: CompanyJobType[],
  code: string | null | undefined
): CompanyJobType {
  if (list.length === 0) return fallback();
  if (code != null) {
    const t = list.find((x) => x.code === code);
    if (t) return t;
  }
  return list.find((x) => x.isDefault) ?? list[0];
}

/** The type a code means in the company; unknown or empty codes fall back to the company default. */
export async function resolve(
  orgId: string | null,
  code: string | null | undefined,
  db: Db = sql
) {
  return pick(await types(orgId, db), code);
}

/** JobTypeService.of(user): the person's job type in their company. */
export async function jobTypeOf(
  user: { organizationId: string | null; jobType: string | null },
  db: Db = sql
): Promise<CompanyJobType> {
  return resolve(user.organizationId, user.jobType, db);
}

/** Code new employees of the company get. */
export async function defaultCode(
  orgId: string,
  db: Db = sql
): Promise<string> {
  return (await resolve(orgId, null, db)).code;
}

/** Only for users without a company (should not happen): the old non-software rules. */
function fallback(): CompanyJobType {
  return {
    id: null,
    orgId: null,
    code: 'NON_SW',
    name: 'Staff',
    monthlyLimitHours: 12,
    weekendMaxHours: 5,
    isDefault: true,
    sortOrder: 0
  };
}

// ------------------------------------------------------------------ management (Overtime operations)

interface PersonRow {
  id: number;
  loginId: string | null;
  fullName: string | null;
  profilePhoto: string | null;
  position: string | null;
  jobType: string | null;
  activeStatus: string | null;
  unitName: string | null;
  unitCode: string | null;
}

async function companyPeople(orgId: string, db: Db): Promise<PersonRow[]> {
  const rows = await db`
    select u.id, u.login_id, u.full_name, u.profile_photo, u."position", u.job_type, u.active_status,
           d.name as unit_name, d.department_code as unit_code
    from users u left join department d on d.id = u.department_id
    where u.organization_id = ${orgId}
    order by u.id`;
  return rows as unknown as PersonRow[];
}

function view(t: CompanyJobType, people: number, def: string) {
  return {
    id: t.id,
    code: t.code,
    name: t.name,
    monthlyLimitHours: t.monthlyLimitHours,
    weekendMaxHours: t.weekendMaxHours,
    isDefault: t.code === def,
    people
  };
}

async function listFor(orgId: string, db: Db) {
  const list = await types(orgId, db);
  const def = pick(list, null).code;
  const counts = new Map<string, number>();
  for (const u of await companyPeople(orgId, db)) {
    if (u.activeStatus === 'N') continue;
    const code = pick(list, u.jobType).code;
    counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  return list.map((t) => view(t, counts.get(t.code) ?? 0, def));
}

/** GET /v1/job-types: job types with monthly limit, weekend/holiday maximum, default and headcount. */
export async function list(p: Principal) {
  await requirePermission(p, PERM);
  return listFor(companyId(p), sql);
}

/** POST /v1/job-types (id null) and PUT /v1/job-types/{id}. */
export async function save(
  p: Principal,
  id: number | null,
  body: Record<string, unknown>
) {
  await requirePermission(p, PERM);
  const orgId = companyId(p);
  return sql.begin(async (tx) => {
    const existing = await types(orgId, tx);
    let current: CompanyJobType | null = null;
    if (id != null) {
      current = existing.find((x) => x.id === id) ?? null;
      if (!current) throw jobTypeNotFound();
    }
    const name = str(body?.name);
    if (name == null || name.length > 80)
      throw badRequest('Give the job type a name (up to 80 characters).');
    if (
      existing.some(
        (x) =>
          x.id !== (current?.id ?? null) &&
          x.name.toLowerCase() === name.toLowerCase()
      )
    )
      throw badRequest('There is already a job type called ' + name + '.');
    const limit = num(body?.monthlyLimitHours);
    if (limit == null || limit < 0 || limit > 300)
      throw badRequest('Monthly limit must be between 0 and 300 hours.');
    const weekend = num(body?.weekendMaxHours);
    if (weekend == null || weekend < 0 || weekend > 10)
      throw badRequest(
        'Weekend and holiday maximum must be between 0 and 10 hours (Cambodian Labour Law: at most 10 working hours a day).'
      );

    const limitChanged = current != null && current.monthlyLimitHours !== limit;
    const weekendHours = Math.floor(weekend + 0.5);
    let saved: CompanyJobType;
    if (current == null) {
      const code =
        'JT_' + randomUUID().replace(/-/g, '').substring(0, 8).toUpperCase();
      const [row] = await tx`
        insert into company_job_type (org_id, code, name, monthly_limit_hours, weekend_max_hours, is_default, sort_order)
        values (${orgId}, ${code}, ${name}, ${limit}, ${weekendHours}, false, ${
          existing.length + 1
        })
        returning id, org_id, code, name, monthly_limit_hours, weekend_max_hours, is_default, sort_order`;
      saved = row as unknown as CompanyJobType;
    } else {
      const [row] = await tx`
        update company_job_type set name = ${name}, monthly_limit_hours = ${limit}, weekend_max_hours = ${weekendHours}
        where id = ${current.id} and org_id = ${orgId}
        returning id, org_id, code, name, monthly_limit_hours, weekend_max_hours, is_default, sort_order`;
      saved = row as unknown as CompanyJobType;
    }
    if (body?.isDefault === true) await makeDefault(orgId, saved.id!, tx);

    // A new limit applies to this month and later months already started, for people of this type.
    if (limitChanged && body?.applyToCurrent === true) {
      const all = await types(orgId, tx);
      const ids = (await companyPeople(orgId, tx))
        .filter((u) => pick(all, u.jobType).code === saved.code)
        .map((u) => u.id);
      const [y, m] = todayLocal().split('-').map(Number);
      if (ids.length > 0) {
        await tx`
          update overtime_balance set monthly_limit_hours = ${limit}
          where user_id in ${tx(ids)} and year = ${y} and month >= ${m}`;
      }
    }
    return listFor(orgId, tx);
  });
}

/** PUT /v1/job-types/{id}/default */
export async function setDefault(p: Principal, id: number) {
  await requirePermission(p, PERM);
  const orgId = companyId(p);
  return sql.begin(async (tx) => {
    const all = await types(orgId, tx);
    const t = all.find((x) => x.id === id);
    if (!t) throw jobTypeNotFound();
    await makeDefault(orgId, t.id!, tx);
    return listFor(orgId, tx);
  });
}

/** DELETE /v1/job-types/{id} (Java JobTypeService.delete). */
export async function deleteJobType(p: Principal, id: number) {
  await requirePermission(p, PERM);
  const orgId = companyId(p);
  return sql.begin(async (tx) => {
    const all = await types(orgId, tx);
    const t = all.find((x) => x.id === id);
    if (!t) throw jobTypeNotFound();
    if (all.length <= 1) throw badRequest('Keep at least one job type.');
    if (t.isDefault)
      throw badRequest(
        'This is the type new employees get. Choose another default first.'
      );
    const people = (await companyPeople(orgId, tx)).filter(
      (u) => u.activeStatus !== 'N' && pick(all, u.jobType).code === t.code
    ).length;
    if (people > 0)
      throw badRequest(
        people +
          (people === 1 ? ' person has' : ' people have') +
          ' this job type. Move them to another type first.'
      );
    await tx`delete from company_job_type where id = ${t.id} and org_id = ${orgId}`;
    return listFor(orgId, tx);
  });
}

/** PUT /v1/job-types/assign { code, userIds }: their current and future overtime months follow the type's limit. */
export async function assign(
  p: Principal,
  code: string | null,
  userIds: unknown[] | null
) {
  await requirePermission(p, PERM);
  const orgId = companyId(p);
  return sql.begin(async (tx) => {
    const [t] = (await tx`
      select id, org_id, code, name, monthly_limit_hours, weekend_max_hours, is_default, sort_order
      from company_job_type where org_id = ${orgId} and code = ${
        code ?? ''
      }`) as unknown as CompanyJobType[];
    if (!t) throw jobTypeNotFound();
    if (userIds == null || userIds.length === 0)
      throw badRequest('Choose at least one person.');
    const [y, m] = todayLocal().split('-').map(Number);
    let n = 0;
    for (const o of userIds) {
      const userId = Number(String(o));
      if (!Number.isSafeInteger(userId)) throw serverError(); // Java: NumberFormatException
      const u = await ownUser(p, userId, tx);
      await tx`update users set job_type = ${t.code} where id = ${u.id} and organization_id = ${orgId}`;
      await tx`
        update overtime_balance set job_type = ${t.code}, monthly_limit_hours = ${t.monthlyLimitHours}
        where user_id = ${u.id} and year = ${y} and month >= ${m}`;
      n++;
    }
    return { updated: n };
  });
}

/** GET /v1/job-types/people: active people with their job type code, by name. */
export async function people(p: Principal) {
  await requirePermission(p, PERM);
  const orgId = companyId(p);
  const all = await types(orgId);
  const rows = (await companyPeople(orgId, sql)).filter(
    (u) => u.activeStatus !== 'N'
  );
  const nameOf = (u: PersonRow) => u.fullName ?? u.loginId ?? '';
  rows.sort((a, b) =>
    nameOf(a) < nameOf(b) ? -1 : nameOf(a) > nameOf(b) ? 1 : 0
  );
  return rows.map((u) => ({
    id: u.id,
    name: u.fullName ?? u.loginId,
    loginId: u.loginId,
    photo: u.profilePhoto,
    position: u.position,
    unitName: u.unitName,
    unitCode: u.unitCode,
    jobType: pick(all, u.jobType).code
  }));
}

// ------------------------------------------------------------------ helpers

async function makeDefault(orgId: string, chosenId: number, db: Db) {
  await db`update company_job_type set is_default = (id = ${chosenId}) where org_id = ${orgId}`;
}

function str(o: unknown): string | null {
  if (o == null) return null;
  const s = String(o).trim();
  return s === '' ? null : s;
}

function num(o: unknown): number | null {
  if (o == null || o === '') return null;
  if (typeof o === 'number') return Number.isNaN(o) ? null : o;
  const s = String(o).trim();
  if (s === '') return null;
  const n = Number(s);
  return Number.isNaN(n) ? null : n;
}
