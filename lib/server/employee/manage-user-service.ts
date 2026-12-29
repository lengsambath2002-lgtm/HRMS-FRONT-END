import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, notFound, serverError } from '../http';
import {
  hasRole,
  loadAttExceptions,
  selectUsers,
  userEntityJson,
  type UserRow
} from '../core/user-model';
import { findUsersByLoginIds, loadCurrentUser } from '../core/user-service';
import {
  id as companyId,
  ownUser,
  ownUserByLoginId
} from '../core/current-company';
import { getAllManagers, getApprovers } from '../core/find-level-manager';
import {
  requestType as parseRequestType,
  type RequestType
} from '../core/approval-workflow-service';
import type { ManagerDto, ManagerUserDto } from '../core/dto-converter';

/** Port of employee/service/ManageUserSevice: assigned managers (table user_manager). */

/** org/model/AssignManagerLevelRequest */
export interface AssignManagerLevelRequest {
  managerLoginId: string | null;
  level: number | null;
}

/** employee/dto/ManageUserSummary (field order as Jackson wrote it). */
export interface ManageUserSummary {
  userId: number;
  userName: string | null;
  loginId: string;
  managers: ManagerDto[];
  approverRemark: string;
  referrerLoginId: ReturnType<typeof userEntityJson>;
  reffererRemark: string;
}

interface Assignment {
  id: number | null;
  managerId: number;
  managerLevel: number;
  enabled: boolean;
  relationshipType: string | null;
  dirty: boolean;
}

/**
 * ManageUserController.filterValidRequests: drops null entries, blank or "string" manager ids and levels
 * that are missing or not positive; null when nothing is left (the services then remove every manager).
 */
export function filterValidRequests(
  requests: unknown
): AssignManagerLevelRequest[] | null {
  if (requests != null && !Array.isArray(requests)) {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
  if (!Array.isArray(requests) || requests.length === 0) return null;
  const valid: AssignManagerLevelRequest[] = [];
  for (const r of requests) {
    if (r == null || typeof r !== 'object') continue;
    const managerLoginId =
      (r as any).managerLoginId == null
        ? null
        : String((r as any).managerLoginId);
    const rawLevel = (r as any).level;
    const level = rawLevel == null ? null : Number(rawLevel);
    if (level != null && !Number.isInteger(level)) {
      throw badRequest(
        'The request could not be read. Check the data you sent.'
      );
    }
    const okId =
      managerLoginId != null &&
      managerLoginId.trim() !== '' &&
      managerLoginId !== 'string';
    const okLevel = level != null && level > 0;
    if (okId && okLevel) valid.push({ managerLoginId, level });
  }
  return valid.length === 0 ? null : valid;
}

/** The enabled managers of an employee in level order, as approval chain DTOs ("LEVEL-<n>"). */
export async function getApprovalChain(
  userId: number,
  db: Db = sql
): Promise<ManagerDto[]> {
  const rows = await db`
    select m.id, m.name, m.login_id, coalesce(um.manager_level, 1) as level
    from user_manager um join users m on m.id = um.manager_id
    where um.user_id = ${userId} and um.enabled = true
    order by coalesce(um.manager_level, 1) asc`;
  return rows.map((r) => ({
    managerId: r.id,
    managerName: r.name,
    loginId: r.loginId,
    level: r.level,
    relationshipType: 'LEVEL-' + r.level
  }));
}

/** POST /admin/manage-user/{loginId}/assign-managers */
export async function assignManagers(
  p: Principal,
  loginIds: string[],
  requests: AssignManagerLevelRequest[] | null
) {
  return save(p, loginIds, requests, 'assign');
}

/** PUT /admin/manage-user/{loginId}/assign-managers */
export async function updateAssignManagers(
  p: Principal,
  loginIds: string[],
  requests: AssignManagerLevelRequest[] | null
) {
  return save(p, loginIds, requests, 'update');
}

async function save(
  p: Principal,
  loginIds: string[],
  requests: AssignManagerLevelRequest[] | null,
  mode: 'assign' | 'update'
): Promise<ManagerUserDto[]> {
  const orgId = companyId(p);
  await sql.begin(async (tx) => {
    const users = await findUsersByLoginIds(orgId, loginIds, tx);
    if (users.length === 0)
      throw notFound(
        mode === 'assign' ? 'User not found' : 'No users found for given IDs'
      );

    if (requests == null || requests.length === 0) {
      for (const u of users)
        await tx`delete from user_manager where user_id = ${u.id}`;
      return;
    }
    validateDuplicateAssignments(requests);

    const managers = new Map<string, UserRow>();
    for (const req of requests) {
      const m = await ownUserByLoginId(p, req.managerLoginId!, tx);
      if (!m)
        throw notFound(
          mode === 'assign'
            ? 'Manager not found'
            : 'Manager not found: ' + req.managerLoginId
        );
      if (!hasRole(m, 'MANAGER_ADMIN'))
        throw badRequest(
          'User ' + req.managerLoginId + ' is not MANAGER ADMIN'
        );
      managers.set(req.managerLoginId!, m);
    }

    for (const user of users) {
      const existing: Assignment[] = (
        await tx`
          select id, manager_id, coalesce(manager_level, 1) as manager_level, enabled, relationship_type
          from user_manager where user_id = ${user.id} and enabled = true order by id`
      ).map((r) => ({
        id: r.id,
        managerId: r.managerId,
        managerLevel: r.managerLevel,
        enabled: !!r.enabled,
        relationshipType: r.relationshipType,
        dirty: false
      }));
      const levelMap = new Map<number, Assignment>();
      for (const a of existing)
        if (a.enabled && !levelMap.has(a.managerLevel))
          levelMap.set(a.managerLevel, a);
      const requested = new Set<number>();
      const added: Assignment[] = [];

      for (const req of requests) {
        requested.add(req.level!);
        const manager = managers.get(req.managerLoginId!)!;
        const atLevel = levelMap.get(req.level!);
        if (atLevel && atLevel.managerId !== manager.id) {
          atLevel.enabled = false;
          atLevel.dirty = true;
        }
        const pool = mode === 'update' ? [...existing, ...added] : existing;
        const same = pool.find(
          (a) => a.managerId === manager.id && a.managerLevel === req.level
        );
        if (same) {
          same.enabled = true;
          same.dirty = true;
        } else {
          added.push({
            id: null,
            managerId: manager.id,
            managerLevel: req.level!,
            enabled: true,
            relationshipType: 'Manager-' + req.level,
            dirty: true
          });
        }
      }
      // levels HR removed
      for (const a of existing) {
        if (a.enabled && !requested.has(a.managerLevel)) {
          a.enabled = false;
          a.dirty = true;
        }
      }
      for (const a of existing) {
        if (a.dirty)
          await tx`update user_manager set enabled = ${a.enabled} where id = ${a.id}`;
      }
      for (const a of added) {
        await tx`
          insert into user_manager (user_id, manager_id, manager_level, relationship_type, enabled)
          values (${user.id}, ${a.managerId}, ${a.managerLevel}, ${a.relationshipType}, ${a.enabled})`;
      }
    }
  });
  return getUserWithManagersDto(p, loginIds);
}

function validateDuplicateAssignments(
  requests: AssignManagerLevelRequest[]
): void {
  const levels = new Set<number>();
  const managers = new Set<string>();
  for (const r of requests) {
    if (levels.has(r.level!))
      throw badRequest('Duplicate manager level: ' + r.level);
    levels.add(r.level!);
    if (managers.has(r.managerLoginId!)) {
      throw badRequest(
        'Manager ' + r.managerLoginId + ' cannot be assigned multiple times'
      );
    }
    managers.add(r.managerLoginId!);
  }
}

/**
 * updateSpecificManagersByIndex (used by the leave module's user update): disables every assignment, then sets
 * the first two ids as "first-manager" / "second-manager" (null skips that position).
 */
export async function updateSpecificManagersByIndex(
  p: Principal,
  userId: number,
  updatedManagerIds: (number | null)[],
  db?: Db
): Promise<void> {
  const run = async (tx: Db) => {
    const user = await ownUser(p, userId, tx);
    await tx`update user_manager set enabled = false, relationship_type = null where user_id = ${user.id} and enabled = true`;
    const n = Math.min(updatedManagerIds.length, 2);
    for (let i = 0; i < n; i++) {
      const managerId = updatedManagerIds[i];
      const relationshipType = i === 0 ? 'first-manager' : 'second-manager';
      if (managerId == null) continue; // the previous assignment of this position is already disabled above
      const [manager] = await selectUsers(
        tx`u.id = ${managerId} and u.organization_id = ${user.organizationId}`,
        undefined,
        tx
      );
      if (!manager) throw notFound('Manager not found');
      if (!hasRole(manager, 'MANAGER_ADMIN')) {
        throw badRequest(
          "User with id '" +
            managerId +
            "' does not have MANAGER_ADMIN role and cannot be assigned as a manager"
        );
      }
      // Java looked the pair up among enabled rows, which were all disabled just before: always a new row
      await tx`
        insert into user_manager (user_id, manager_id, enabled, relationship_type, manager_level)
        values (${user.id}, ${managerId}, true, ${relationshipType}, 1)`;
    }
  };
  if (db) await run(db);
  else await sql.begin((tx) => run(tx));
}

/** One employee of my company with their managers. */
export async function getUserWithManagersDtoById(
  p: Principal,
  userId: number
): Promise<ManagerUserDto> {
  const user = await ownUser(p, userId);
  return {
    userId: user.id,
    userName: user.name,
    loginId: user.loginId,
    managers: await getAllManagers(user.id)
  };
}

/** GET /admin/manage-user/{loginId}/managers (and the result of the assign calls). */
export async function getUserWithManagersDto(
  p: Principal,
  loginIds: string[]
): Promise<ManagerUserDto[]> {
  const users = await findUsersByLoginIds(companyId(p), loginIds);
  if (users.length === 0) throw notFound('User not found');
  const out: ManagerUserDto[] = [];
  for (const u of users) {
    out.push({
      userId: u.id,
      userName: u.name,
      loginId: u.loginId,
      managers: await getAllManagers(u.id)
    });
  }
  return out;
}

/**
 * GET /summary/getManagerApprover?requestType: the signed-in user's approvers for a kind of request (LEAVE by
 * default) and the HR admin who can see the request (the referrer: themselves for an HR admin, else the
 * company's HR admin, preferring one in a department named "HR").
 */
export async function getUserLogInWithManagersDto(
  p: Principal,
  requestType?: string | null
): Promise<ManageUserSummary> {
  const user = await loadCurrentUser(p);
  let type: RequestType = 'LEAVE';
  if (requestType != null && requestType.trim() !== '')
    type = parseRequestType(requestType);
  const managers = await getApprovers(user, type);

  let referrer: UserRow;
  if (!hasRole(user, 'HR_ADMIN')) {
    const candidates = await selectUsers(
      sql`u.organization_id = ${user.organizationId}
          and exists (select 1 from user_roles r where r.user_id = u.id and r.role = 'HR_ADMIN')
          and (u.active_status is null or u.active_status <> 'N')`,
      sql`(case when d.name = 'HR' then 0 else 1 end) asc, u.id asc`
    );
    if (candidates.length === 0) {
      // NotFoundExceptionClass wrapped in RuntimeException by the Java service
      throw serverError(
        'Failed to retrieve HR user: Your company has no HR admin.'
      );
    }
    referrer = candidates[0];
  } else {
    referrer = user;
  }
  const att = await loadAttExceptions([referrer.id]);
  return {
    userId: user.id,
    userName: user.name,
    loginId: user.loginId,
    managers,
    approverRemark: 'This User are able to approve your request',
    referrerLoginId: userEntityJson(referrer, att.get(referrer.id) ?? []),
    reffererRemark: 'This User is able to see your request'
  };
}
