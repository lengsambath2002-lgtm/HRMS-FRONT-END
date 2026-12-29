import 'server-only';
import { sql, type Db } from '../db';
import { notFound } from '../http';
import { todayLocal } from '../time';
import { delegateOf, type RequestType } from './approval-workflow-service';
import { getApprovers } from './find-level-manager';

/**
 * Approver resolution for the request engine (lib/server/requests). Same order as FindLevelManager:
 * the company's approval workflow for this type, else the employee's assigned managers (user_manager),
 * else the HR-admin fallback. Delegations in effect on `day` are applied on every path.
 */

export type WorkflowType = RequestType; // 'LEAVE' | 'OVERTIME' | 'ATTENDANCE' | 'HR_REQUEST'

export interface ResolvedApprover {
  /** 1 = decides first */
  level: number;
  /** users.id who decides this level (after delegation) */
  approverId: number;
  /** users.id originally due before delegation (equal to approverId when not delegated) */
  originalApproverId: number;
  /** "workflow-level-n" | "manager-level-n" | "hr-admin" | "self-top-admin" */
  source: string;
}

/**
 * Ordered approvers of an employee of company `orgId` for a request of this workflow type.
 * 404 "Employee not found." when the employee is not in the company. Duplicates are dropped and the
 * employee never approves their own request, except a company's only HR admin ("self-top-admin").
 */
export async function resolveApprovers(
  orgId: string,
  employeeUserId: number,
  workflowType: WorkflowType,
  db: Db = sql,
  day: string = todayLocal()
): Promise<ResolvedApprover[]> {
  const [emp] = await db`
    select id, organization_id, department_id from users where id = ${employeeUserId} and organization_id = ${orgId}`;
  if (!emp) throw notFound('Employee not found.');
  const raw = await getApprovers(
    {
      id: emp.id,
      organizationId: emp.organizationId,
      departmentId: emp.departmentId
    },
    workflowType,
    day,
    db
  );
  const out: ResolvedApprover[] = [];
  const used = new Set<number>();
  for (const a of raw) {
    if (a.managerId == null) continue;
    // workflow approvers already had delegations applied by resolve()
    const isWorkflow = String(a.relationshipType ?? '').startsWith(
      'workflow-level-'
    );
    const approverId = isWorkflow
      ? a.managerId
      : (await delegateOf(orgId, a.managerId, workflowType, day, db)) ??
        a.managerId;
    const selfTop = a.relationshipType === 'self-top-admin';
    if (used.has(approverId) || (approverId === employeeUserId && !selfTop))
      continue;
    // the delegate must still be an active employee of the company
    const [ok] = await db`
      select 1 from users where id = ${approverId} and organization_id = ${orgId} and active_status is distinct from 'N'`;
    if (!ok) continue;
    used.add(approverId);
    out.push({
      level: out.length + 1,
      approverId,
      originalApproverId: a.managerId,
      source: String(a.relationshipType ?? '')
    });
  }
  return out;
}

/** Users that `delegateUserId` currently decides for (direct or chained delegations, at most 5 hops). */
export async function delegatorsOf(
  orgId: string,
  delegateUserId: number,
  workflowType: WorkflowType,
  day: string = todayLocal(),
  db: Db = sql
): Promise<number[]> {
  const found = new Set<number>();
  let frontier = [delegateUserId];
  for (let i = 0; i < 5 && frontier.length > 0; i++) {
    const rows = await db`
      select distinct delegator_id from org_approval_delegation
      where org_id = ${orgId} and delegate_id in ${db(
        frontier
      )} and active = true
        and start_date <= ${day} and end_date >= ${day} and (request_type is null or request_type = ${workflowType})`;
    frontier = [];
    for (const r of rows) {
      const id = Number(r.delegatorId);
      if (id !== delegateUserId && !found.has(id)) {
        found.add(id);
        frontier.push(id);
      }
    }
  }
  return [...found];
}

/** True when `delegateUserId` may decide in place of `delegatorUserId` today (delegation chain). */
export async function isDelegateFor(
  orgId: string,
  delegateUserId: number,
  delegatorUserId: number,
  workflowType: WorkflowType,
  day: string = todayLocal(),
  db: Db = sql
): Promise<boolean> {
  if (delegateUserId === delegatorUserId) return false;
  return (
    await delegatorsOf(orgId, delegateUserId, workflowType, day, db)
  ).includes(delegatorUserId);
}

/** The approver themself, or someone they delegated to. */
export async function canActFor(
  orgId: string,
  actorUserId: number,
  approverUserId: number,
  workflowType: WorkflowType,
  day: string = todayLocal(),
  db: Db = sql
): Promise<boolean> {
  return (
    actorUserId === approverUserId ||
    isDelegateFor(orgId, actorUserId, approverUserId, workflowType, day, db)
  );
}
