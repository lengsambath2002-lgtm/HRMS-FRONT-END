import 'server-only';
import { sql } from '../db';
import type { Principal } from '../auth';
import { todayLocal } from '../time';
import { ownUser, tree as loadTree, type OrgTree } from '../core/org-support';
import { ORG_UNIT_TYPES, type OrgUnitType } from '../core/org-tree-rules';
import {
  activePeople,
  allCurrentAssignments,
  cmp,
  personView,
  type Person
} from './common';
import { positionsOf } from './job-catalog-service';
import { ensureOrgSetup } from './org-bootstrap';

/** Port of org/service/ReportingService: who reports to whom (level-1 approvers), and dashboard numbers. */

/** employee id -> level-1 manager id (first row by id), for the company's employees. */
async function managerOf(orgId: string): Promise<Map<number, number>> {
  const rows = await sql`
    select um.user_id, um.manager_id from user_manager um join users u on u.id = um.user_id
    where u.organization_id = ${orgId} and coalesce(um.manager_level, 1) = 1 and um.enabled = true
    order by um.id`;
  const out = new Map<number, number>();
  // rs.getLong on a null manager_id gave 0 in Java; such rows never match an employee.
  for (const r of rows)
    if (!out.has(r.userId)) out.set(r.userId, r.managerId ?? 0);
  return out;
}

const person = (u: Person, t: OrgTree) => personView(u, t, false);
const byFullName = (a: Person, b: Person) =>
  cmp(a.fullName ?? '', b.fullName ?? '');

/** People tree by reporting line: top people (no manager in the company) with nested reports. */
export async function tree(p: Principal) {
  const orgId = p.orgId;
  await ensureOrgSetup(orgId);
  const units = await loadTree(orgId);
  const people = await activePeople(orgId);
  const byId = new Map(people.map((u) => [u.id, u]));
  const mgr = await managerOf(orgId);
  const reports = new Map<number, Person[]>();
  const top: Person[] = [];
  for (const u of people) {
    const m = mgr.get(u.id);
    if (m != null && byId.has(m) && m !== u.id) {
      if (!reports.has(m)) reports.set(m, []);
      reports.get(m)!.push(u);
    } else top.push(u);
  }
  const count = (u: Person) => (reports.get(u.id) ?? []).length;
  top.sort((a, b) => count(b) - count(a) || byFullName(a, b));
  const seen = new Set<number>();
  const node = (u: Person): Record<string, unknown> => {
    const n: Record<string, unknown> = person(u, units);
    if (seen.has(u.id)) {
      n.reports = [];
      return n;
    }
    seen.add(u.id);
    n.reports = [...(reports.get(u.id) ?? [])].sort(byFullName).map(node);
    return n;
  };
  return top.map(node);
}

/** One person's managers up the line and their direct and indirect reports. */
export async function forPerson(p: Principal, userId: number) {
  const orgId = p.orgId;
  await ensureOrgSetup(orgId);
  const user = await ownUser(p, userId);
  const units = await loadTree(orgId);
  const mgr = await managerOf(orgId);
  const byId = new Map((await activePeople(orgId)).map((u) => [u.id, u]));
  const chain: Record<string, unknown>[] = [];
  const seen = new Set<number>([userId]);
  let m = mgr.get(userId);
  while (m != null && byId.has(m) && !seen.has(m)) {
    seen.add(m);
    chain.push(person(byId.get(m)!, units));
    m = mgr.get(m);
  }
  const direct: Record<string, unknown>[] = [];
  let indirect = 0;
  const todo = [userId];
  const visited = new Set<number>([userId]);
  while (todo.length) {
    const cur = todo.shift()!;
    for (const [emp, boss] of mgr) {
      if (cur === boss && byId.has(emp) && !visited.has(emp)) {
        visited.add(emp);
        if (cur === userId) direct.push(person(byId.get(emp)!, units));
        else indirect++;
        todo.push(emp);
      }
    }
  }
  const self: Person = {
    id: user.id,
    loginId: user.loginId,
    fullName: user.fullName,
    email: user.email,
    position: user.position,
    profilePhoto: user.profilePhoto,
    activeStatus: user.activeStatus,
    hiredDate: user.hiredDate,
    departmentId: user.departmentId,
    departmentName: user.department?.name ?? null
  };
  return {
    person: person(self, units),
    managers: chain,
    directReports: direct,
    indirectReportCount: indirect
  };
}

/** Numbers for the organization dashboard. */
export async function summary(p: Principal) {
  const orgId = p.orgId;
  await ensureOrgSetup(orgId);
  const units = await loadTree(orgId);
  const people = await activePeople(orgId);
  const byType: Record<string, number> = {};
  for (const t of Object.keys(ORG_UNIT_TYPES) as OrgUnitType[]) {
    const n = units.units.filter((d) => d.unitTypeOrDefault === t).length;
    if (n > 0) byType[t] = n; // type code; the screen translates it
  }
  const holders = new Map<number, number>();
  for (const a of await allCurrentAssignments(orgId, todayLocal())) {
    if (a.positionId != null)
      holders.set(a.positionId, (holders.get(a.positionId) ?? 0) + 1);
  }
  let positions = 0,
    headcount = 0,
    vacancies = 0;
  for (const x of await positionsOf(orgId)) {
    if (!x.active) continue;
    positions++;
    headcount += x.headcount;
    vacancies += Math.max(0, x.headcount - (holders.get(x.id) ?? 0));
  }
  const mgr = await managerOf(orgId);
  const recentChanges = await sql`
    select id, org_id, entity_type, entity_id, action, detail, actor_user_id, created_at
    from org_change_log where org_id = ${orgId} and entity_type <> 'CALENDAR_EVENT'
    order by created_at desc, id desc limit 15`;
  return {
    employees: people.length,
    unassigned: people.filter((u) => u.departmentId == null).length,
    withoutManager: people.filter((u) => !mgr.has(u.id)).length,
    units: units.units.length,
    unitsWithoutHead: units.units.filter((d) => d.headUserId == null).length,
    unitsByType: byType,
    positions,
    plannedHeadcount: headcount,
    vacancies,
    recentChanges: recentChanges.map((r) => ({
      id: r.id,
      orgId: r.orgId,
      entityType: r.entityType,
      entityId: r.entityId,
      action: r.action,
      detail: r.detail,
      actorUserId: r.actorUserId,
      createdAt: r.createdAt
    }))
  };
}
