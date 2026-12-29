import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, conflict, notFound } from '../http';
import { nowLocal, todayLocal } from '../time';
import {
  PERM_ORG,
  PERM_EMPLOYEES,
  requireOrgPermission,
  ownUser,
  ownUnit,
  tree as loadTree,
  log,
  text,
  longVal,
  type OrgTree
} from '../core/org-support';
import * as rules from '../core/org-tree-rules';
import { ORG_UNIT_TYPES, type OrgUnitType } from '../core/org-tree-rules';
import type { DepartmentJson } from '../core/user-model';
import { loadOrganization } from '../core/user-model';
import { systemRole, assign } from '../core/role-service';
import {
  activePeople,
  allCurrentAssignments,
  cmp,
  has,
  nameOf,
  normalizeCode,
  parseBool,
  personView,
  type Person
} from './common';
import { positionsOf } from './job-catalog-service';
import { resyncReportingManagers, transfer } from './assignment-service';
import { ensureOrgSetup } from './org-bootstrap';

/** Port of org/service/OrgUnitService: tree, create, edit, drag-move, delete, heads, members, chart. */

const label = (t: OrgUnitType) => ORG_UNIT_TYPES[t].label;
const bySortThenName = (a: DepartmentJson, b: DepartmentJson) =>
  (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || cmp(a.name, b.name);
const byFullName = (a: Person, b: Person) =>
  cmp(a.fullName ?? '', b.fullName ?? '');

// ------------------------------------------------------------------ read

/** The company and its units (flat; each has parentId), with head and head-count details. */
export async function tree(p: Principal, db: Db = sql) {
  const orgId = p.orgId;
  await ensureOrgSetup(orgId);
  const t = await loadTree(orgId, db);
  const people = await activePeople(orgId, db);
  const userById = new Map(people.map((u) => [u.id, u]));
  const direct = new Map<number, number>();
  for (const u of people)
    if (u.departmentId != null)
      direct.set(u.departmentId, (direct.get(u.departmentId) ?? 0) + 1);
  const children = rules.childrenOf(t.parentOf);
  const holders = new Map<number, number>();
  for (const a of await allCurrentAssignments(orgId, todayLocal(), db)) {
    if (a.positionId != null)
      holders.set(a.positionId, (holders.get(a.positionId) ?? 0) + 1);
  }
  const posStats = new Map<number, [number, number]>();
  for (const x of await positionsOf(orgId, db)) {
    if (x.unitId == null || !x.active) continue;
    const s = posStats.get(x.unitId) ?? [0, 0];
    s[0]++;
    s[1] += Math.max(0, x.headcount - (holders.get(x.id) ?? 0));
    posStats.set(x.unitId, s);
  }
  const nodes = [];
  for (const d of t.units) {
    const n = await node(d, userById, db);
    let total = 0;
    for (const u of t.subtree(d.id)) total += direct.get(u) ?? 0;
    n.memberCount = direct.get(d.id) ?? 0;
    n.totalCount = total;
    n.childCount = (children.get(d.id) ?? []).length;
    const s = posStats.get(d.id) ?? [0, 0];
    n.positionCount = s[0];
    n.vacancyCount = s[1];
    n.path = t.path(d.id);
    nodes.push(n);
  }
  const org = await loadOrganization(orgId, db);
  return {
    company: { id: orgId, name: org?.name ?? null, code: org?.code ?? null },
    units: nodes,
    unassignedCount: people.filter((u) => u.departmentId == null).length,
    employeeCount: people.length
  };
}

/** People of a unit (optionally with all sub-units), or the people in no unit when unitId is null. */
export async function members(
  p: Principal,
  unitId: number | null,
  includeSubUnits: boolean,
  db: Db = sql
) {
  const orgId = p.orgId;
  await ensureOrgSetup(orgId);
  const t = await loadTree(orgId, db);
  let units: Set<number> | null = null;
  if (unitId != null) {
    await ownUnit(orgId, unitId, db);
    units = includeSubUnits ? t.subtree(unitId) : new Set([unitId]);
  }
  const headOf = (u: Person) =>
    u.departmentId == null ? null : t.headOf.get(u.departmentId) ?? null;
  return (await activePeople(orgId, db))
    .filter((u) =>
      units == null
        ? u.departmentId == null
        : u.departmentId != null && units.has(u.departmentId)
    )
    .sort(
      (a, b) =>
        Number(a.id !== headOf(a)) - Number(b.id !== headOf(b)) ||
        byFullName(a, b)
    )
    .map((u) => personView(u, t, true));
}

/** Everyone in the company with their unit, for the drag source list and pickers. */
export async function people(p: Principal, q: string | null) {
  const orgId = p.orgId;
  await ensureOrgSetup(orgId);
  const t = await loadTree(orgId);
  const query = q == null ? '' : q.trim().toLowerCase();
  const contains = (s: string | null) =>
    s != null && s.toLowerCase().includes(query);
  return (await activePeople(orgId))
    .filter(
      (u) =>
        query === '' ||
        contains(u.fullName) ||
        contains(u.loginId) ||
        contains(u.email) ||
        contains(u.position)
    )
    .sort(byFullName)
    .map((u) => personView(u, t, true));
}

/** Org chart: units nested with their head and (optionally) members, starting from the company. */
export async function chart(p: Principal, withMembers: boolean) {
  const orgId = p.orgId;
  await ensureOrgSetup(orgId);
  const t = await loadTree(orgId);
  const all = await activePeople(orgId);
  const userById = new Map(all.map((u) => [u.id, u]));
  const byUnit = new Map<number, Person[]>();
  for (const u of all) {
    if (u.departmentId == null) continue;
    if (!byUnit.has(u.departmentId)) byUnit.set(u.departmentId, []);
    byUnit.get(u.departmentId)!.push(u);
  }
  const children = rules.childrenOf(t.parentOf);
  const chartNode = async (
    d: DepartmentJson
  ): Promise<Record<string, unknown>> => {
    const n = await node(d, userById, sql);
    const mem = byUnit.get(d.id) ?? [];
    n.memberCount = mem.length;
    if (withMembers) {
      n.members = mem
        .filter((u) => u.id !== d.headUserId)
        .sort(byFullName)
        .map((u) => personView(u, t, true));
    }
    const kids = (children.get(d.id) ?? [])
      .map((id) => t.byId.get(id)!)
      .filter(Boolean)
      .sort(bySortThenName);
    const out = [];
    for (const c of kids) out.push(await chartNode(c));
    n.children = out;
    return n;
  };
  const roots = [];
  for (const d of t.units.filter(
    (d) => d.parentId == null || !t.byId.has(d.parentId)
  ))
    roots.push(await chartNode(d));
  const org = await loadOrganization(orgId);
  return { company: { id: orgId, name: org?.name ?? null }, units: roots };
}

// ------------------------------------------------------------------ change

export async function create(p: Principal, body: Record<string, unknown>) {
  await requireOrgPermission(p, PERM_ORG);
  const orgId = p.orgId;
  body = body ?? {};
  return sql.begin(async (tx) => {
    const name = text(body, 'name');
    if (name == null) throw badRequest('Name is required.');
    const type = unitType(body, 'DEPARTMENT');
    const parentId = longVal(body, 'parentId');
    const t = await loadTree(orgId, tx);
    let parent: DepartmentJson | null = null;
    if (parentId != null) {
      parent = await ownUnit(orgId, parentId, tx);
      if (!rules.mayBeUnder(type, parent.unitTypeOrDefault)) {
        throw badRequest(
          'A ' +
            label(type) +
            ' cannot be placed under a ' +
            label(parent.unitTypeOrDefault) +
            '.'
        );
      }
    }
    const code = await uniqueCode(orgId, text(body, 'code') ?? name, tx);
    const sortOrder = t.units.filter((u) => u.parentId === parentId).length;
    const now = nowLocal();
    const [d] = await tx`
      insert into department (organization_id, name, department_code, unit_type, description, parent_id,
        parent_department_code, sort_order, active, created_at, updated_at)
      values (${orgId}, ${name}, ${code}, ${type}, ${text(
        body,
        'description'
      )}, ${parentId},
        ${parent?.departmentCode ?? null}, ${sortOrder}, true, ${now}, ${now})
      returning id`;
    const head = longVal(body, 'headUserId');
    if (head != null) await setHead(p, d.id, head, tx);
    await log(
      p,
      orgId,
      'UNIT',
      d.id,
      'CREATE',
      { name, type, parentId: String(parentId) },
      tx
    );
    return node(await ownUnit(orgId, d.id, tx), new Map(), tx);
  });
}

export async function update(
  p: Principal,
  id: number,
  body: Record<string, unknown>
) {
  await requireOrgPermission(p, PERM_ORG);
  const orgId = p.orgId;
  body = body ?? {};
  return sql.begin(async (tx) => {
    const d = await ownUnit(orgId, id, tx);
    const before = { name: d.name, type: d.unitTypeOrDefault };
    const set: Record<string, unknown> = {};
    const name = text(body, 'name');
    if (has(body, 'name')) {
      if (name == null) throw badRequest('Name is required.');
      set.name = name;
    }
    if (has(body, 'code')) {
      let code = text(body, 'code');
      if (code == null) throw badRequest('Code is required.');
      code = normalizeCode(code);
      const [same] = await tx`
        select id from department where department_code = ${code} and organization_id = ${orgId} order by id limit 1`;
      if (same && same.id !== id)
        throw conflict('Another unit already uses code ' + code + '.');
      set.departmentCode = code;
      // children keep the legacy text link in step
      await tx`
        update department set parent_department_code = ${code}, updated_at = ${nowLocal()}
        where organization_id = ${orgId} and parent_id = ${id}`;
    }
    if (has(body, 'unitType')) {
      const type = unitType(body, d.unitTypeOrDefault);
      const t = await loadTree(orgId, tx);
      if (
        d.parentId != null &&
        !rules.mayBeUnder(type, t.typeOf.get(d.parentId))
      ) {
        throw badRequest(
          'A ' +
            label(type) +
            ' cannot sit under a ' +
            label(t.typeOf.get(d.parentId)!) +
            '.'
        );
      }
      for (const c of t.units) {
        if (c.parentId === id && !rules.mayBeUnder(c.unitTypeOrDefault, type)) {
          throw badRequest(
            'Sub-unit ' +
              c.name +
              ' (' +
              label(c.unitTypeOrDefault) +
              ') cannot sit under a ' +
              label(type) +
              '. Move it first.'
          );
        }
      }
      set.unitType = type;
    }
    if (has(body, 'description')) set.description = text(body, 'description');
    if (has(body, 'active')) {
      const active = parseBool(body.active);
      if (!active) {
        const [c] =
          await tx`select count(*)::int as n from users where department_id = ${id}`;
        if (c.n > 0)
          throw conflict(
            'Move the people out of this unit before deactivating it.'
          );
      }
      set.active = active;
    }
    set.updatedAt = nowLocal();
    await tx`update department set ${tx(
      set
    )} where id = ${id} and organization_id = ${orgId}`;
    if (has(body, 'headUserId'))
      await setHead(p, id, longVal(body, 'headUserId'), tx);
    await log(p, orgId, 'UNIT', id, 'UPDATE', { before, change: body }, tx);
    return node(await ownUnit(orgId, id, tx), new Map(), tx);
  });
}

/** Drag-and-drop: put the unit under parentId (null = top level) at index. */
export async function move(
  p: Principal,
  id: number,
  parentId: number | null,
  index: number | null
) {
  await requireOrgPermission(p, PERM_ORG);
  const orgId = p.orgId;
  return sql.begin(async (tx) => {
    const t = await loadTree(orgId, tx);
    const d = t.byId.get(id);
    if (!d) throw notFound('Unit not found.');
    const why = rules.whyNotMove(t.parentOf, t.typeOf, id, parentId);
    if (why != null) throw badRequest(why);
    const oldParent = d.parentId;
    const parent = parentId == null ? null : t.byId.get(parentId)!;
    const now = nowLocal();
    await tx`
      update department set parent_id = ${parentId}, parent_department_code = ${
        parent?.departmentCode ?? null
      }, updated_at = ${now}
      where id = ${id}`;
    const siblings = t.units
      .filter((u) => u.parentId === parentId && u.id !== id)
      .sort(bySortThenName)
      .map((u) => u.id);
    const order = rules.reorder(
      siblings,
      id,
      index == null ? siblings.length : index
    );
    for (let i = 0; i < order.length; i++) {
      await tx`update department set sort_order = ${i}, updated_at = ${now} where id = ${order[i]}`;
    }
    if (oldParent !== parentId) {
      // Heads above have changed for everyone in the moved branch.
      await resyncReportingManagers(orgId, rules.subtree(t.parentOf, id), tx);
    }
    await log(
      p,
      orgId,
      'UNIT',
      id,
      'MOVE',
      {
        fromParentId: String(oldParent),
        toParentId: String(parentId),
        index: String(index)
      },
      tx
    );
    return tree(p, tx);
  });
}

export async function deleteUnit(p: Principal, id: number): Promise<void> {
  await requireOrgPermission(p, PERM_ORG);
  const orgId = p.orgId;
  await sql.begin(async (tx) => {
    const d = await ownUnit(orgId, id, tx);
    const [c] =
      await tx`select count(*)::int as n from department where parent_id = ${id}`;
    if (c.n > 0) throw conflict('Move or delete the sub-units first.');
    const [u] =
      await tx`select count(*)::int as n from users where department_id = ${id}`;
    if (u.n > 0) throw conflict('Move the people out of this unit first.');
    const [x] =
      await tx`select count(*)::int as n from org_job_position where org_id = ${orgId} and unit_id = ${id}`;
    if (x.n > 0)
      throw conflict("Move or delete this unit's job positions first.");
    await tx`delete from department where id = ${id} and organization_id = ${orgId}`;
    await log(p, orgId, 'UNIT', id, 'DELETE', { name: d.name }, tx);
  });
}

/**
 * Makes userId the head of the unit (null removes the head). The head gets the company's Manager
 * role if they only had the Employee role, and everyone below now reports to them.
 */
export async function setHead(
  p: Principal,
  unitId: number,
  userId: number | null,
  db?: Db
): Promise<Record<string, unknown>> {
  if (!db) return sql.begin((tx) => setHead(p, unitId, userId, tx));
  await requireOrgPermission(p, PERM_ORG);
  const orgId = p.orgId;
  const d = await ownUnit(orgId, unitId, db);
  const old = d.headUserId;
  if (userId != null) {
    const head = await ownUser(p, userId, db);
    if (head.activeStatus === 'N')
      throw badRequest('This employee is not active.');
    const roles = head.roles ?? [];
    if (roles.length === 0 || (roles.length === 1 && roles[0] === 'USER')) {
      const r = await systemRole(orgId, 'MANAGER_ADMIN', db);
      if (r) await assign(head, r.id, db);
    }
  }
  await db`update department set head_user_id = ${userId}, updated_at = ${nowLocal()} where id = ${unitId}`;
  if (old !== userId) {
    const t = await loadTree(orgId, db);
    await resyncReportingManagers(orgId, t.subtree(unitId), db);
    await log(
      p,
      orgId,
      'UNIT',
      unitId,
      'SET_HEAD',
      { from: String(old), to: String(userId) },
      db
    );
  }
  return node({ ...d, headUserId: userId }, new Map(), db);
}

/** Drag-and-drop people into a unit: each is transferred (history kept, approver = unit head). */
export async function addMembers(
  p: Principal,
  unitId: number,
  userIds: number[],
  effectiveDate: string | null,
  reason: string | null
) {
  await requireOrgPermission(p, PERM_EMPLOYEES);
  const orgId = p.orgId;
  return sql.begin(async (tx) => {
    const unit = await ownUnit(orgId, unitId, tx);
    if (!unit.activeUnit) throw badRequest('This unit is not active.');
    if (userIds == null || userIds.length === 0)
      throw badRequest('Choose at least one employee.');
    for (const uid of userIds) {
      const u = await ownUser(p, uid, tx);
      if (u.departmentId != null && u.departmentId === unitId) continue;
      await transfer(p, uid, unitId, effectiveDate, reason, tx);
    }
    return members(p, unitId, false, tx);
  });
}

// ------------------------------------------------------------------ helpers

async function node(
  d: DepartmentJson,
  userById: Map<number, Person>,
  db: Db
): Promise<Record<string, unknown>> {
  const n: Record<string, unknown> = {};
  n.id = d.id;
  n.name = d.name;
  n.code = d.departmentCode;
  n.type = d.unitTypeOrDefault;
  n.typeLabel = label(d.unitTypeOrDefault);
  n.parentId = d.parentId;
  n.sortOrder = d.sortOrder ?? 0;
  n.active = d.activeUnit;
  n.description = d.description;
  n.headUserId = d.headUserId;
  let head: Pick<
    Person,
    'id' | 'fullName' | 'loginId' | 'position' | 'profilePhoto'
  > | null = null;
  if (d.headUserId != null) {
    head = userById.get(d.headUserId) ?? null;
    if (!head) {
      const [u] =
        await db`select id, full_name, login_id, position, profile_photo from users where id = ${d.headUserId}`;
      head = (u as any) ?? null;
    }
  }
  n.head =
    head == null
      ? null
      : {
          id: head.id,
          name: nameOf(head),
          position: head.position ?? '',
          photo: head.profilePhoto ?? ''
        };
  return n;
}

async function uniqueCode(
  orgId: string,
  wanted: string,
  db: Db
): Promise<string> {
  let base = normalizeCode(wanted);
  if (base === '') base = 'UNIT';
  let code = base;
  let i = 2;
  while (
    (
      await db`select 1 from department where department_code = ${code} and organization_id = ${orgId} limit 1`
    ).length > 0
  ) {
    code = base + '-' + i++;
  }
  return code;
}

function unitType(
  body: Record<string, unknown>,
  fallback: OrgUnitType
): OrgUnitType {
  const t = text(body, 'unitType');
  if (t == null) return fallback;
  const u = t.toUpperCase();
  if (!rules.isOrgUnitType(u)) throw badRequest('Unknown unit type: ' + t);
  return u;
}

export type { OrgTree };
