import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, conflict, notFound } from '../http';
import { nowLocal, todayLocal } from '../time';
import type { UserRow } from './user-model';
import type { ManagerDto } from './dto-converter';
import { isOrgUnitType, nearestHeadOfType, ancestors } from './org-tree-rules';
import {
  PERM_WORKFLOWS,
  log,
  longVal,
  ownUnit,
  ownUser,
  requireOrgPermission,
  text,
  tree,
  type OrgTree
} from './org-support';
import { loadCurrentUser } from './user-service';

/**
 * Port of org/service/ApprovalWorkflowService: configurable approval workflows and delegations, and
 * the resolution of an employee's approvers for a kind of request. Leave/overtime/requests use
 * find-level-manager.getApprovers, which asks resolve() first.
 */

export type RequestType = 'LEAVE' | 'OVERTIME' | 'ATTENDANCE' | 'HR_REQUEST';
const REQUEST_TYPES: RequestType[] = [
  'LEAVE',
  'OVERTIME',
  'ATTENDANCE',
  'HR_REQUEST'
];
export type ApproverType =
  | 'REPORTING_MANAGER'
  | 'UNIT_HEAD'
  | 'PARENT_UNIT_HEAD'
  | 'UNIT_TYPE_HEAD'
  | 'HR_ADMIN'
  | 'SPECIFIC_USER';
const APPROVER_TYPES: ApproverType[] = [
  'REPORTING_MANAGER',
  'UNIT_HEAD',
  'PARENT_UNIT_HEAD',
  'UNIT_TYPE_HEAD',
  'HR_ADMIN',
  'SPECIFIC_USER'
];

export interface ApprovalStep {
  id: number;
  level: number;
  approverType: ApproverType;
  approverUserId: number | null;
  unitType: string | null;
}

export interface ApprovalWorkflow {
  id: number;
  orgId: string;
  name: string;
  requestType: RequestType;
  unitId: number | null;
  active: boolean;
  /** level ascending */
  steps: ApprovalStep[];
  createdAt: string | null;
  updatedAt: string | null;
}

/** 400 "Request type must be ..." unless one of LEAVE, OVERTIME, ATTENDANCE, HR_REQUEST (case-insensitive). */
export function requestType(t: unknown): RequestType {
  const v = String(t).toUpperCase();
  if (!REQUEST_TYPES.includes(v as RequestType)) {
    throw badRequest(
      'Request type must be LEAVE, OVERTIME, ATTENDANCE or HR_REQUEST.'
    );
  }
  return v as RequestType;
}

async function loadWorkflows(
  where: unknown,
  db: Db
): Promise<ApprovalWorkflow[]> {
  const rows = await db`
    select w.id, w.org_id, w.name, w.request_type, w.unit_id, w.active, w.created_at, w.updated_at,
           coalesce((select json_agg(json_build_object('id', s.id, 'level', s.level, 'approverType', s.approver_type,
                       'approverUserId', s.approver_user_id, 'unitType', s.unit_type) order by s.level asc)
                     from org_approval_step s where s.workflow_id = w.id), '[]') as steps
    from org_approval_workflow w where ${where as any}
    order by w.request_type asc, w.id asc`;
  return rows as unknown as ApprovalWorkflow[];
}

// ------------------------------------------------------------------ resolution

type Subject = Pick<UserRow, 'id' | 'organizationId' | 'departmentId'>;

function workflowFor(
  all: ApprovalWorkflow[],
  t: OrgTree,
  employee: Subject
): ApprovalWorkflow | null {
  if (all.length === 0) return null;
  const unitId = employee.departmentId;
  const chain =
    unitId != null ? [unitId, ...ancestors(t.parentOf, unitId)] : [];
  // findByOrgIdAndRequestTypeAndActiveTrue had no ORDER BY; id order is used here
  const sorted = [...all].sort((a, b) => a.id - b.id);
  for (const u of chain)
    for (const wf of sorted) if (wf.unitId === u) return wf;
  return sorted.find((wf) => wf.unitId == null) ?? null;
}

async function activeWorkflows(orgId: string, type: RequestType, db: Db) {
  return loadWorkflows(
    db`w.org_id = ${orgId} and w.request_type = ${type} and w.active = true`,
    db
  );
}

async function approverFor(
  step: ApprovalStep,
  employee: Subject,
  t: OrgTree,
  orgId: string,
  db: Db
): Promise<number | null> {
  const unitId = employee.departmentId;
  switch (step.approverType) {
    case 'REPORTING_MANAGER': {
      const [a] = await db`
        select reporting_manager_id from org_employee_assignment
        where org_id = ${orgId} and user_id = ${
          employee.id
        } and is_primary = true
          and start_date <= ${todayLocal()} and (end_date is null or end_date >= ${todayLocal()})
          and reporting_manager_id is not null
        order by id desc limit 1`;
      let m: number | null = a?.reportingManagerId ?? null;
      if (m == null) {
        const [um] = await db`
          select manager_id from user_manager where user_id = ${employee.id} and coalesce(manager_level, 1) = 1
            and enabled = true order by id limit 1`;
        m = um?.managerId ?? null;
      }
      return m != null ? m : t.nearestHead(unitId, employee.id);
    }
    case 'UNIT_HEAD':
      return t.nearestHead(unitId, employee.id);
    case 'PARENT_UNIT_HEAD': {
      const parent = unitId == null ? null : t.parentOf.get(unitId) ?? null;
      return parent == null ? null : t.nearestHead(parent, employee.id);
    }
    case 'UNIT_TYPE_HEAD': {
      const ut = isOrgUnitType(step.unitType) ? step.unitType : null;
      return nearestHeadOfType(
        t.parentOf,
        t.headOf,
        t.typeOf,
        unitId,
        ut,
        employee.id
      );
    }
    case 'HR_ADMIN': {
      const [h] = await db`
        select min(u.id) as id from users u
        where u.organization_id = ${orgId} and u.id <> ${employee.id}
          and u.active_status is distinct from 'N'
          and exists (select 1 from user_roles r where r.user_id = u.id and r.role = 'HR_ADMIN')`;
      return h?.id ?? null;
    }
    case 'SPECIFIC_USER':
      return step.approverUserId;
  }
  return null;
}

/** Follows active delegations in effect on `day` (at most 5 hops, no loops). */
export async function delegateOf(
  orgId: string,
  approver: number | null,
  type: RequestType,
  day: string,
  db: Db = sql
): Promise<number | null> {
  let cur = approver;
  const seen = new Set<number>();
  for (let i = 0; i < 5 && cur != null && !seen.has(cur); i++) {
    seen.add(cur);
    const [d] = await db`
      select delegate_id from org_approval_delegation
      where org_id = ${orgId} and delegator_id = ${cur} and active = true
        and start_date <= ${day} and end_date >= ${day} and (request_type is null or request_type = ${type})
      order by id limit 1`;
    if (!d) break;
    cur = d.delegateId;
  }
  return cur;
}

/**
 * Approvers of `employee` for a request of this type, level 1 first, delegations applied
 * ({managerId, managerName (full name, else login id), loginId, level, "workflow-level-<n>"}).
 * Empty when no workflow applies (callers then use the assigned managers). `day` defaults to today.
 */
export async function resolve(
  employee: Subject | null,
  type: RequestType,
  day: string | null = null,
  db: Db = sql
): Promise<ManagerDto[]> {
  if (!employee || !employee.organizationId) return [];
  const orgId = employee.organizationId;
  const all = await activeWorkflows(orgId, type, db);
  if (all.length === 0) return [];
  const t = await tree(orgId, db);
  const wf = workflowFor(all, t, employee);
  if (!wf) return [];
  const on = day ?? todayLocal();
  const out: ManagerDto[] = [];
  const used = new Set<number>();
  let level = 1;
  for (const step of wf.steps) {
    let approver = await approverFor(step, employee, t, orgId, db);
    approver = await delegateOf(orgId, approver, type, on, db);
    if (approver == null || approver === employee.id || used.has(approver))
      continue;
    used.add(approver);
    const [u] = await db`
      select id, full_name, login_id from users
      where id = ${approver} and organization_id = ${orgId} and active_status is distinct from 'N'`;
    if (!u) continue;
    out.push({
      managerId: u.id,
      managerName: u.fullName ?? u.loginId,
      loginId: u.loginId,
      level,
      relationshipType: 'workflow-level-' + level
    });
    level++;
  }
  return out;
}

/** What the workflow would give for an employee (settings screen). */
export async function preview(p: Principal, userId: number, type: string) {
  const u = await ownUser(p, userId);
  const rt = requestType(type);
  const t = await tree(u.organizationId!);
  const wf = workflowFor(
    await activeWorkflows(u.organizationId!, rt, sql),
    t,
    u
  );
  return {
    workflow: wf == null ? null : { id: wf.id, name: wf.name },
    approvers: await resolve(u, rt, todayLocal()),
    usesManualManagers: wf == null
  };
}

// ------------------------------------------------------------------ workflows CRUD

async function namesOf(orgId: string, db: Db): Promise<Map<number, string>> {
  const rows =
    await db`select id, full_name, login_id from users where organization_id = ${orgId}`;
  return new Map(
    rows.map((u) => [u.id as number, (u.fullName ?? u.loginId) as string])
  );
}

/** The company's workflows (request type, then id). */
export async function list(p: Principal, db: Db = sql) {
  const orgId = p.orgId;
  const t = await tree(orgId, db);
  const names = await namesOf(orgId, db);
  return (await loadWorkflows(db`w.org_id = ${orgId}`, db)).map((wf) => ({
    id: wf.id,
    name: wf.name,
    requestType: wf.requestType,
    unitId: wf.unitId,
    unitPath: wf.unitId == null ? null : t.path(wf.unitId),
    active: wf.active,
    steps: wf.steps.map((s) => ({
      level: s.level,
      approverType: s.approverType,
      approverUserId: s.approverUserId,
      approverName:
        s.approverUserId == null ? null : names.get(s.approverUserId) ?? null,
      unitType: s.unitType
    }))
  }));
}

const toBool = (v: unknown) => String(v).toLowerCase() === 'true';

/**
 * Creates (id null) or updates a workflow. Body: name, requestType, unitId (null = company default),
 * active, steps:[{approverType, approverUserId, unitType}]. Returns list().
 */
export async function save(
  p: Principal,
  id: number | null,
  body: Record<string, any>
) {
  const me = await requireOrgPermission(p, PERM_WORKFLOWS);
  const orgId = me.organizationId!;
  body = body ?? {};
  return sql.begin(async (tx) => {
    let wf: ApprovalWorkflow;
    if (id == null) {
      wf = {
        id: 0,
        orgId,
        name: null as any,
        requestType: null as any,
        unitId: null,
        active: true,
        steps: [],
        createdAt: null,
        updatedAt: null
      };
    } else {
      const [found] = await loadWorkflows(
        tx`w.id = ${id} and w.org_id = ${orgId}`,
        tx
      );
      if (!found) throw notFound('Workflow not found.');
      wf = found;
    }
    if (text(body, 'name') != null) wf.name = text(body, 'name')!;
    if (wf.name == null) throw badRequest('Name is required.');
    if ('requestType' in body || wf.requestType == null)
      wf.requestType = requestType(text(body, 'requestType'));
    if ('unitId' in body) {
      const unit = longVal(body, 'unitId');
      if (unit != null) await ownUnit(orgId, unit, tx);
      wf.unitId = unit;
    }
    if ('active' in body) wf.active = toBool(body.active);
    const others = await loadWorkflows(tx`w.org_id = ${orgId}`, tx);
    const clash = others.some(
      (o) =>
        o.id !== wf.id &&
        o.active &&
        wf.active &&
        o.requestType === wf.requestType &&
        o.unitId === wf.unitId
    );
    if (clash)
      throw conflict(
        'An active workflow for this request type and unit already exists.'
      );
    let steps: Omit<ApprovalStep, 'id'>[] | null = null;
    if ('steps' in body) {
      const raw = body.steps as Record<string, any>[] | null;
      if (!raw || raw.length === 0)
        throw badRequest('Add at least one approval level.');
      if (raw.length > 10) throw badRequest('At most 10 approval levels.');
      steps = [];
      let level = 1;
      for (const s of raw) {
        const lv = level++;
        const at = String(s?.approverType).toUpperCase();
        if (!APPROVER_TYPES.includes(at as ApproverType))
          throw badRequest('Unknown approver type: ' + s?.approverType);
        const step: Omit<ApprovalStep, 'id'> = {
          level: lv,
          approverType: at as ApproverType,
          approverUserId: null,
          unitType: null
        };
        if (step.approverType === 'SPECIFIC_USER') {
          const uid = longVal(s, 'approverUserId');
          if (uid == null)
            throw badRequest('Choose the person for level ' + lv + '.');
          await ownUser(p, uid, tx);
          step.approverUserId = uid;
        }
        if (step.approverType === 'UNIT_TYPE_HEAD') {
          const ut = String(text(s, 'unitType')).toUpperCase();
          if (!isOrgUnitType(ut))
            throw badRequest('Choose the unit type for level ' + lv + '.');
          step.unitType = ut;
        }
        steps.push(step);
      }
    }
    if ((steps ?? wf.steps).length === 0)
      throw badRequest('Add at least one approval level.');
    const now = nowLocal();
    let savedId = wf.id;
    if (id == null) {
      const [r] = await tx`
        insert into org_approval_workflow (org_id, name, request_type, unit_id, active, created_at, updated_at)
        values (${orgId}, ${wf.name}, ${wf.requestType}, ${wf.unitId}, ${wf.active}, ${now}, ${now}) returning id`;
      savedId = r.id;
    } else {
      await tx`
        update org_approval_workflow set name = ${wf.name}, request_type = ${wf.requestType}, unit_id = ${wf.unitId},
          active = ${wf.active}, updated_at = ${now}
        where id = ${savedId} and org_id = ${orgId}`;
    }
    if (steps) {
      await tx`delete from org_approval_step where workflow_id = ${savedId}`;
      for (const s of steps) {
        await tx`
          insert into org_approval_step (workflow_id, level, approver_type, approver_user_id, unit_type)
          values (${savedId}, ${s.level}, ${s.approverType}, ${s.approverUserId}, ${s.unitType})`;
      }
    }
    await log(
      p,
      orgId,
      'WORKFLOW',
      savedId,
      id == null ? 'CREATE' : 'UPDATE',
      body,
      tx
    );
    return list(p, tx);
  });
}

/** RoleService-style delete of a workflow (renamed from delete). */
export async function deleteWorkflow(p: Principal, id: number): Promise<void> {
  const me = await requireOrgPermission(p, PERM_WORKFLOWS);
  const orgId = me.organizationId!;
  await sql.begin(async (tx) => {
    const [wf] =
      await tx`select id, name from org_approval_workflow where id = ${id} and org_id = ${orgId}`;
    if (!wf) throw notFound('Workflow not found.');
    await tx`delete from org_approval_step where workflow_id = ${id}`;
    await tx`delete from org_approval_workflow where id = ${id} and org_id = ${orgId}`;
    await log(p, orgId, 'WORKFLOW', id, 'DELETE', { name: wf.name }, tx);
  });
}

// ------------------------------------------------------------------ delegations

/** The company's delegations, newest start first. */
export async function delegations(p: Principal, db: Db = sql) {
  const orgId = p.orgId;
  const names = await namesOf(orgId, db);
  const today = todayLocal();
  const rows = await db`
    select id, delegator_id, delegate_id, start_date, end_date, request_type, reason, active
    from org_approval_delegation where org_id = ${orgId} order by start_date desc`;
  return rows.map((d) => ({
    id: d.id,
    delegatorId: d.delegatorId,
    delegatorName: names.get(d.delegatorId) ?? null,
    delegateId: d.delegateId,
    delegateName: names.get(d.delegateId) ?? null,
    startDate: d.startDate,
    endDate: d.endDate,
    requestType: d.requestType,
    reason: d.reason,
    active: d.active,
    inEffect: d.active && !(today < d.startDate) && !(today > d.endDate)
  }));
}

function parseDay(v: unknown): string {
  const s = String(v).substring(0, 10);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    Number.isNaN(Date.parse(s + 'T00:00:00Z'))
  ) {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
  return s;
}

/**
 * Creates (id null) or updates a delegation. Body: delegatorId (default: me), delegateId, startDate,
 * endDate, requestType (optional), reason, active. Delegating for someone else needs workflows.manage.
 */
export async function saveDelegation(
  p: Principal,
  id: number | null,
  body: Record<string, any>
) {
  const me = await loadCurrentUser(p);
  const orgId = me.organizationId!;
  body = body ?? {};
  return sql.begin(async (tx) => {
    let d: any = {
      delegatorId: null,
      delegateId: null,
      startDate: null,
      endDate: null,
      requestType: null,
      reason: null,
      active: true
    };
    if (id != null) {
      const [found] = await tx`
        select id, delegator_id, delegate_id, start_date, end_date, request_type, reason, active
        from org_approval_delegation where id = ${id} and org_id = ${orgId}`;
      if (!found) throw notFound('Delegation not found.');
      d = found;
    }
    const delegator: number =
      longVal(body, 'delegatorId') ?? (id == null ? me.id : d.delegatorId);
    if (delegator !== me.id || (id != null && d.delegatorId !== me.id)) {
      await requireOrgPermission(p, PERM_WORKFLOWS);
    }
    await ownUser(p, delegator, tx);
    const delegate: number | null = longVal(body, 'delegateId') ?? d.delegateId;
    if (delegate == null) throw badRequest('Choose who approves instead.');
    if (delegate === delegator) throw badRequest('Choose someone else.');
    await ownUser(p, delegate, tx);
    const start: string | null =
      body.startDate != null ? parseDay(body.startDate) : d.startDate;
    const end: string | null =
      body.endDate != null ? parseDay(body.endDate) : d.endDate;
    if (start == null || end == null)
      throw badRequest('Start and end dates are required.');
    if (end < start) throw badRequest('The end date is before the start date.');
    let rt: RequestType | null = d.requestType;
    if ('requestType' in body) {
      const t = text(body, 'requestType');
      rt = t == null ? null : requestType(t);
    }
    const reason = 'reason' in body ? text(body, 'reason') : d.reason;
    const active = 'active' in body ? toBool(body.active) : d.active;
    let savedId = id;
    if (id == null) {
      const [r] = await tx`
        insert into org_approval_delegation (org_id, delegator_id, delegate_id, start_date, end_date, request_type, reason, active, created_at)
        values (${orgId}, ${delegator}, ${delegate}, ${start}, ${end}, ${rt}, ${reason}, ${active}, ${nowLocal()}) returning id`;
      savedId = r.id;
    } else {
      await tx`
        update org_approval_delegation set delegator_id = ${delegator}, delegate_id = ${delegate}, start_date = ${start},
          end_date = ${end}, request_type = ${rt}, reason = ${reason}, active = ${active}
        where id = ${id} and org_id = ${orgId}`;
    }
    await log(
      p,
      orgId,
      'DELEGATION',
      savedId,
      id == null ? 'CREATE' : 'UPDATE',
      body,
      tx
    );
    return delegations(p, tx);
  });
}

export async function deleteDelegation(
  p: Principal,
  id: number
): Promise<void> {
  const me = await loadCurrentUser(p);
  const orgId = me.organizationId!;
  await sql.begin(async (tx) => {
    const [d] =
      await tx`select id, delegator_id from org_approval_delegation where id = ${id} and org_id = ${orgId}`;
    if (!d) throw notFound('Delegation not found.');
    if (d.delegatorId !== me.id) await requireOrgPermission(p, PERM_WORKFLOWS);
    await tx`delete from org_approval_delegation where id = ${id} and org_id = ${orgId}`;
    await log(p, orgId, 'DELEGATION', id, 'DELETE', null, tx);
  });
}
