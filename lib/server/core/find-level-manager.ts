import 'server-only';
import { sql, type Db } from '../db';
import type { ManagerDto } from './dto-converter';
import type { UserRow } from './user-model';
import { resolve, type RequestType } from './approval-workflow-service';

/** Port of org/service/FindLevelManager: who approves an employee's requests. */

/** The fields of an employee approver resolution reads. */
export type ApproverSubject = Pick<
  UserRow,
  'id' | 'organizationId' | 'departmentId'
>;

/**
 * Approvers of a request of this kind: the company's approval workflow for the employee's unit when one
 * applies, otherwise the employee's assigned managers, otherwise the company's HR admin fallback.
 * `day` ("yyyy-MM-dd") defaults to today in the app's zone.
 */
export async function getApprovers(
  user: ApproverSubject,
  type: RequestType | null,
  day?: string,
  db: Db = sql
): Promise<ManagerDto[]> {
  if (type != null) {
    const fromWorkflow = await resolve(user, type, day ?? null, db);
    if (fromWorkflow.length > 0) return fromWorkflow;
  }
  const managers = await getAllManagers(user.id, db);
  return managers.length === 0 ? fallbackApprovers(user, db) : managers;
}

/**
 * Nobody above this person: the company's other active HR admin with the lowest id approves
 * ("hr-admin"); the only HR admin of a company approves their own requests ("self-top-admin").
 */
export async function fallbackApprovers(
  user: ApproverSubject,
  db: Db = sql
): Promise<ManagerDto[]> {
  if (!user.organizationId) return [];
  const admins = await db`
    select u.id, u.full_name, u.login_id from users u
    where u.organization_id = ${user.organizationId}
      and upper(coalesce(u.active_status, 'Y')) = 'Y'
      and exists (select 1 from user_roles r where r.user_id = u.id and r.role = 'HR_ADMIN')
    order by u.id`;
  const others = admins.filter((a) => a.id !== user.id);
  const chosen =
    others.length > 0
      ? others.slice(0, 1)
      : admins.filter((a) => a.id === user.id);
  return chosen.map((a) => ({
    managerId: a.id,
    managerName:
      a.fullName == null || String(a.fullName).trim() === ''
        ? a.loginId
        : a.fullName,
    loginId: a.loginId,
    level: 1,
    relationshipType: a.id === user.id ? 'self-top-admin' : 'hr-admin'
  }));
}

/**
 * The employee's enabled user_manager rows, level 1 first: {managerId, managerName (users.name),
 * loginId, level, relationshipType: "manager-level-<n>"}.
 */
export async function getAllManagers(
  userId: number,
  db: Db = sql
): Promise<ManagerDto[]> {
  const rows = await db`
    select m.id as manager_id, m.name as manager_name, m.login_id, um.manager_level
    from user_manager um join users m on m.id = um.manager_id
    where um.user_id = ${userId} and um.enabled = true
    order by um.manager_level asc`;
  return rows.map((r) => ({
    managerId: r.managerId,
    managerName: r.managerName,
    loginId: r.loginId,
    level: r.managerLevel ?? null,
    relationshipType: 'manager-level-' + (r.managerLevel ?? null)
  }));
}
