import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, notFound } from '../http';
import { nowLocal } from '../time';
import {
  departmentJsonSql,
  type DepartmentJson,
  type UserRow
} from './user-model';
import * as rules from './org-tree-rules';
import type { OrgUnitType } from './org-tree-rules';
import { loadCurrentUser } from './user-service';
import { requirePermission } from './role-service';
import { ownUser as companyOwnUser } from './current-company';

/** Port of org/service/OrgSupport: shared helpers of the organization module. */

export const PERM_ORG = 'departments.manage';
export const PERM_JOBS = 'jobs.manage';
export const PERM_EMPLOYEES = 'employees.manage';
export const PERM_WORKFLOWS = 'workflows.manage';

/** Signed-in user (any role). */
export const me = (p: Principal): Promise<UserRow> => loadCurrentUser(p);
export const orgId = (p: Principal): string => p.orgId;
/** Signed-in user, who must be HR or have the permission (403 otherwise). */
export const requireOrgPermission = (
  p: Principal,
  permission: string
): Promise<UserRow> => requirePermission(p, permission);
/** Employee of the signed-in user's company, 404 "Employee not found.". */
export const ownUser = (
  p: Principal,
  userId: number,
  db: Db = sql
): Promise<UserRow> => companyOwnUser(p, userId, db);

/** Unit of the company, or 404 "Unit not found.". */
export async function ownUnit(
  orgId: string,
  unitId: number,
  db: Db = sql
): Promise<DepartmentJson> {
  const [u] = await units(orgId, db, unitId);
  if (!u) throw notFound('Unit not found.');
  return u;
}

/** The company's units (Department entity JSON) ordered by sort order, then name. */
export async function units(
  orgId: string,
  db: Db = sql,
  onlyId?: number
): Promise<DepartmentJson[]> {
  const rows = await db`
    select ${departmentJsonSql(db)} as j
    from department d left join organization dorg on dorg.id = d.organization_id
    where d.organization_id = ${orgId} ${
      onlyId != null ? db`and d.id = ${onlyId}` : db``
    }
    order by d.sort_order asc nulls last, d.name asc`;
  return rows.map((r) => r.j as DepartmentJson);
}

/** Read-only snapshot of a company's units (OrgSupport.Tree). */
export interface OrgTree {
  units: DepartmentJson[];
  byId: Map<number, DepartmentJson>;
  parentOf: rules.ParentMap;
  typeOf: Map<number, OrgUnitType>;
  headOf: Map<number, number>;
  nearestHead(
    unitId: number | null | undefined,
    employeeId: number | null | undefined
  ): number | null;
  subtree(unitId: number): Set<number>;
  /** "Head Office / Finance / Payroll", null for an unknown unit */
  path(unitId: number | null | undefined): string | null;
  /** nearest unit of the type at or above the unit */
  nearestOfType(
    unitId: number | null | undefined,
    type: OrgUnitType
  ): DepartmentJson | null;
}

export function buildTree(list: DepartmentJson[]): OrgTree {
  const byId = new Map<number, DepartmentJson>();
  const parentOf: rules.ParentMap = new Map();
  const typeOf = new Map<number, OrgUnitType>();
  const headOf = new Map<number, number>();
  for (const d of list) {
    byId.set(d.id, d);
    parentOf.set(d.id, d.parentId);
    typeOf.set(d.id, d.unitTypeOrDefault);
    if (d.headUserId != null) headOf.set(d.id, d.headUserId);
  }
  return {
    units: list,
    byId,
    parentOf,
    typeOf,
    headOf,
    nearestHead: (unitId, employeeId) =>
      rules.nearestHead(parentOf, headOf, unitId, employeeId),
    subtree: (unitId) => rules.subtree(parentOf, unitId),
    path(unitId) {
      if (unitId == null || !byId.has(unitId)) return null;
      const names = [byId.get(unitId)!.name];
      for (const a of rules.ancestors(parentOf, unitId))
        if (byId.has(a)) names.unshift(byId.get(a)!.name);
      return names.join(' / ');
    },
    nearestOfType(unitId, type) {
      if (unitId == null) return null;
      if (typeOf.get(unitId) === type) return byId.get(unitId) ?? null;
      for (const a of rules.ancestors(parentOf, unitId))
        if (typeOf.get(a) === type) return byId.get(a) ?? null;
      return null;
    }
  };
}

/** The company's tree. */
export async function tree(orgId: string, db: Db = sql): Promise<OrgTree> {
  return buildTree(await units(orgId, db));
}

/**
 * Audit row in org_change_log. `detail` may be a string or any JSON value (cut to 2000 characters).
 * `actor` is the signed-in user (null for system changes: cron, bootstrap).
 */
export async function log(
  actor: Principal | null,
  orgId: string,
  entityType: string,
  entityId: number | null,
  action: string,
  detail: unknown,
  db: Db = sql
): Promise<void> {
  let text: string | null;
  try {
    text =
      detail == null
        ? null
        : typeof detail === 'string'
        ? detail
        : JSON.stringify(detail);
  } catch {
    text = String(detail);
  }
  if (text != null && text.length > 2000) text = text.substring(0, 2000);
  await db`
    insert into org_change_log (org_id, entity_type, entity_id, action, detail, actor_user_id, created_at)
    values (${orgId}, ${entityType}, ${entityId}, ${action}, ${text}, ${
      actor?.userId ?? null
    }, ${nowLocal()})`;
}

/** Body helpers (OrgUnitService.text / longVal). */
export function text(
  body: Record<string, unknown>,
  key: string
): string | null {
  const v = body?.[key];
  if (v == null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

/** Whole number from a body field; null when missing/blank/"null"; 400 "Invalid <key>." otherwise. */
export function longVal(
  body: Record<string, unknown>,
  key: string
): number | null {
  const v = body?.[key];
  if (v == null || String(v).trim() === '' || String(v) === 'null') return null;
  const s = String(v);
  if (!/^[+-]?\d+$/.test(s)) throw badRequestInvalid(key);
  return Number(s);
}

const badRequestInvalid = (key: string) => badRequest('Invalid ' + key + '.');
