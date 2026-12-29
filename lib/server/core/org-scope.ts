import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { forbidden } from '../http';
import { hasRole, type UserRow } from './user-model';
import { roleOf, effectiveScope, type DataScope } from './role-service';
import { tree } from './org-support';
import { loadCurrentUser } from './user-service';

/**
 * Port of org/service/OrgScope: the part of the company a user may see, from their role's scope:
 * COMPANY (everyone), UNIT_TREE (units they head or belong to and all below, plus their reports, and
 * the reports' reports), OWN_UNIT (their unit, units they head, direct reports) or SELF.
 */

export interface Reach {
  scope: DataScope;
  /** null = everyone in the company */
  userIds: Set<number> | null;
  /** null = every unit */
  unitIds: Set<number> | null;
}

export const everyone = (r: Reach) => r.userIds === null;
export const seesUser = (r: Reach, id: number | null | undefined) =>
  r.userIds === null || (id != null && r.userIds.has(id));
export const seesUnit = (r: Reach, id: number | null | undefined) =>
  r.unitIds === null || (id != null && r.unitIds.has(id));

type ScopeSubject = Pick<
  UserRow,
  'id' | 'organizationId' | 'companyRoleId' | 'roles' | 'departmentId'
>;

/** The user's scope: HR admins COMPANY unless their role sets one; otherwise the role's effective scope. */
export async function scopeOf(
  me: ScopeSubject,
  db: Db = sql
): Promise<DataScope> {
  const r = await roleOf(me, db);
  if (hasRole(me, 'HR_ADMIN'))
    return r == null || r.dataScope == null ? 'COMPANY' : r.dataScope;
  if (r) return effectiveScope(r);
  if (hasRole(me, 'CEO')) return 'COMPANY';
  if (hasRole(me, 'MANAGER_ADMIN')) return 'UNIT_TREE';
  return 'SELF';
}

export async function reachOf(me: ScopeSubject, db: Db = sql): Promise<Reach> {
  const scope = await scopeOf(me, db);
  if (scope === 'COMPANY') return { scope, userIds: null, unitIds: null };
  const orgId = me.organizationId!;
  const users = new Set<number>([me.id]);
  const units = new Set<number>();
  if (scope === 'SELF') return { scope, userIds: users, unitIds: units };

  const t = await tree(orgId, db);
  const own = me.departmentId;
  const headed = t.units.filter((d) => d.headUserId === me.id).map((d) => d.id);
  if (scope === 'UNIT_TREE') {
    if (headed.length === 0 && own != null)
      t.subtree(own).forEach((u) => units.add(u));
    for (const h of headed) t.subtree(h).forEach((u) => units.add(u));
  } else {
    if (own != null) units.add(own);
    headed.forEach((h) => units.add(h));
  }
  if (units.size > 0) {
    const inUnits = await db`
      select id from users where organization_id = ${orgId} and department_id in ${db(
        [...units]
      )}`;
    inUnits.forEach((r) => users.add(r.id));
  }
  const rels = await db`
    select um.user_id, um.manager_id from user_manager um join users u on u.id = um.user_id
    where u.organization_id = ${orgId} and coalesce(um.manager_level, 1) = 1 and um.enabled = true`;
  const reportsOf = new Map<number, number[]>();
  for (const r of rels) {
    if (!reportsOf.has(r.managerId)) reportsOf.set(r.managerId, []);
    reportsOf.get(r.managerId)!.push(r.userId);
  }
  const todo = [me.id];
  const seen = new Set<number>();
  while (todo.length) {
    const m = todo.shift()!;
    if (seen.has(m)) continue;
    seen.add(m);
    for (const r of reportsOf.get(m) ?? []) {
      users.add(r);
      if (scope === 'UNIT_TREE') todo.push(r);
    }
  }
  return { scope, userIds: users, unitIds: units };
}

/** The signed-in user's reach. */
export async function mine(p: Principal): Promise<Reach> {
  return reachOf(await loadCurrentUser(p));
}

/** Keeps the items whose user the signed-in user may see. */
export async function filter<T>(
  p: Principal,
  items: T[] | null,
  userIdOf: (item: T) => number | null | undefined
): Promise<T[] | null> {
  const reach = await mine(p);
  if (everyone(reach) || items == null) return items;
  return items.filter((i) => seesUser(reach, userIdOf(i)));
}

/** 403 unless the signed-in user may see this employee. */
export async function requireSees(p: Principal, userId: number): Promise<void> {
  if (!seesUser(await mine(p), userId)) {
    throw forbidden('This employee is outside your part of the organization.');
  }
}
