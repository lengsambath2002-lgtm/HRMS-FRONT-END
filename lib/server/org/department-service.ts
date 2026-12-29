import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, notFound } from '../http';
import { nowLocal } from '../time';
import {
  departmentJsonSql,
  loadDepartmentJson,
  type DepartmentJson
} from '../core/user-model';
import { loadCurrentUser } from '../core/user-service';

/**
 * Port of org/service/DepartmentService (/admin/department). Departments are maintained in HRMS;
 * HR creates, renames and removes them through the admin API. Returns the Department entity JSON.
 */

export interface DepartmentRequest {
  name?: string | null;
  departmentCode?: string | null;
  parentDepartmentCode?: string | null;
}

const isBlank = (s: unknown): boolean => s == null || String(s).trim() === '';
const trimToNull = (s: unknown): string | null =>
  isBlank(s) ? null : String(s).trim();

async function myOrgId(p: Principal): Promise<string | null> {
  const me = await loadCurrentUser(p);
  return me.organizationId ?? null;
}

async function select(where: unknown, db: Db = sql): Promise<DepartmentJson[]> {
  const rows = await db`
    select ${departmentJsonSql(db)} as j
    from department d left join organization dorg on dorg.id = d.organization_id
    where ${where as any}`;
  return rows.map((r) => r.j as DepartmentJson);
}

async function nameTaken(orgId: string, name: string, db: Db) {
  return (
    (
      await db`select 1 from department where name = ${name} and organization_id = ${orgId} limit 1`
    ).length > 0
  );
}

async function codeTaken(orgId: string, code: string, db: Db) {
  return (
    (
      await db`select 1 from department where department_code = ${code} and organization_id = ${orgId} limit 1`
    ).length > 0
  );
}

export async function createDepartment(
  p: Principal,
  request: DepartmentRequest
): Promise<DepartmentJson> {
  const orgId = await myOrgId(p);
  if (isBlank(request?.name)) throw badRequest('Department name is required.');
  const name = String(request.name).trim();
  const code = isBlank(request.departmentCode)
    ? name.toUpperCase().replace(/\s+/g, '_')
    : String(request.departmentCode).trim();
  return sql.begin(async (tx) => {
    if (orgId == null) throw badRequest('The employee has no company.');
    if (await nameTaken(orgId, name, tx))
      throw badRequest('A department named "' + name + '" already exists.');
    if (await codeTaken(orgId, code, tx))
      throw badRequest('Department code "' + code + '" is already used.');
    const now = nowLocal();
    const [d] = await tx`
      insert into department (organization_id, name, department_code, parent_department_code, unit_type, active,
        sort_order, created_at, updated_at)
      values (${orgId}, ${name}, ${code}, ${trimToNull(
        request.parentDepartmentCode
      )}, 'DEPARTMENT', true, 0, ${now}, ${now})
      returning id`;
    return (await loadDepartmentJson(orgId, d.id, tx))!;
  });
}

export async function updateDepartment(
  p: Principal,
  id: number,
  request: DepartmentRequest
): Promise<DepartmentJson> {
  request = request ?? {};
  return sql.begin(async (tx) => {
    const d = await findInMyOrganization(p, id, tx);
    const orgId = d.organization!.id;
    const set: Record<string, unknown> = {};
    if (!isBlank(request.name) && String(request.name).trim() !== d.name) {
      const name = String(request.name).trim();
      if (await nameTaken(orgId, name, tx))
        throw badRequest('A department named "' + name + '" already exists.');
      set.name = name;
    }
    if (
      !isBlank(request.departmentCode) &&
      String(request.departmentCode).trim() !== d.departmentCode
    ) {
      const code = String(request.departmentCode).trim();
      if (await codeTaken(orgId, code, tx))
        throw badRequest('Department code "' + code + '" is already used.');
      set.departmentCode = code;
    }
    if (request.parentDepartmentCode != null)
      set.parentDepartmentCode = trimToNull(request.parentDepartmentCode);
    set.updatedAt = nowLocal();
    await tx`update department set ${tx(set)} where id = ${id}`;
    return (await loadDepartmentJson(orgId, id, tx))!;
  });
}

/** Only empty departments can be deleted, so no employee loses their department. */
export async function deleteDepartment(
  p: Principal,
  id: number
): Promise<void> {
  await sql.begin(async (tx) => {
    const d = await findInMyOrganization(p, id, tx);
    const [c] =
      await tx`select count(*)::int as n from users where department_id = ${id}`;
    if (c.n > 0) {
      throw badRequest(
        'Move the ' +
          c.n +
          ' employee(s) in "' +
          d.name +
          '" to another department first.'
      );
    }
    await tx`delete from department where id = ${id}`;
  });
}

async function findInMyOrganization(
  p: Principal,
  id: number,
  db: Db
): Promise<DepartmentJson> {
  const orgId = await myOrgId(p);
  const d = orgId == null ? null : await loadDepartmentJson(orgId, id, db);
  if (!d) throw notFound('Department not found: ' + id);
  return d;
}

/** Departments of my company that have at least one active employee. */
export async function getDepartmentsByOrganization(
  p: Principal
): Promise<DepartmentJson[]> {
  const orgId = await myOrgId(p);
  if (orgId == null) return [];
  return select(sql`d.organization_id = ${orgId}
    and d.id in (select department_id from users where active_status = 'Y' group by department_id)`);
}

/** The URL's organization id is ignored: always the signed-in user's company (all of its departments). */
export async function getDepartmentsByOrganizationId(
  p: Principal
): Promise<DepartmentJson[]> {
  const orgId = await myOrgId(p);
  if (orgId == null) return [];
  return select(sql`d.organization_id = ${orgId}`);
}
