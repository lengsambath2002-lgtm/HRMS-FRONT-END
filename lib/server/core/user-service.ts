import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
  serverError
} from '../http';
import { todayLocal } from '../time';
import {
  hasRole,
  isActiveUser,
  selectUsers,
  sortRoles,
  userEntityJson,
  type Role,
  type MultiDevice,
  type UserRow
} from './user-model';
import {
  convertUserToUserDTO,
  type UserDto,
  type ManagerDto
} from './dto-converter';
import { getAllManagers } from './find-level-manager';
import { assertRoomForOneMore } from './plan-limits';
import { defaultDays, defaultHourSet, leaveTypesFor } from './company-settings';
import { getCurrentYear } from './date-utils';
import { ensureTenantSettings } from './tenant-settings-bootstrap';
import { sendHtmlEmail } from './email-service';
import { runSafely } from './service-async';

/**
 * Port of employee/service/UserService: the signed-in employee and the user helpers other modules use.
 * Controller-only glue (CRUD screens) belongs to the employee module, which builds on these.
 */

// ------------------------------------------------------------------ signed-in user

const cache = new WeakMap<Principal, Promise<UserRow>>();

/**
 * getLoggedInUser(): the users row of the signed-in employee (login id + company from the token), with
 * department, work hours, contract and roles. 404 "Logged-in user not found" for an auth account that
 * has no employee row. Cached per request (per Principal object) unless `db` is given or fresh = true.
 */
export function loadCurrentUser(
  p: Principal,
  opts: { db?: Db; fresh?: boolean } = {}
): Promise<UserRow> {
  const useCache = !opts.db && !opts.fresh;
  if (useCache) {
    const hit = cache.get(p);
    if (hit) return hit;
  }
  const load = (async () => {
    const [u] = await selectUsers(
      sql`u.login_id = ${p.loginId} and u.organization_id = ${p.orgId}`,
      undefined,
      opts.db ?? sql
    );
    if (!u) throw notFound('Logged-in user not found');
    void ensureTenantSettings(p.orgId);
    return u;
  })();
  if (useCache) {
    cache.set(p, load);
    load.catch(() => cache.delete(p));
  }
  return load;
}

/** Alias with the Java name. */
export const getLoggedInUser = loadCurrentUser;

/**
 * Company of the signed-in user. The token's company is the user's company (loadPrincipal checks it),
 * so no query is needed; "Your account has no company." (403) only when it is missing.
 */
export function myOrgId(p: Principal): string {
  if (!p.orgId) throw forbidden('Your account has no company.');
  return p.orgId;
}

/** Employee with this id in the signed-in user's company, or 404 "Employee not found.". */
export async function ownUserById(
  p: Principal,
  userId: number | null | undefined,
  db: Db = sql
): Promise<UserRow> {
  if (userId == null) throw notFound('Employee not found.');
  const [u] = await selectUsers(
    sql`u.organization_id = ${myOrgId(p)} and u.id = ${userId}`,
    undefined,
    db
  );
  if (!u) throw notFound('Employee not found.');
  return u;
}

// ------------------------------------------------------------------ lookups (always within one company)

/** Employee of the company with this login id, or null (findByLoginIdAndOrganization_Id). */
export async function findUserByLoginId(
  orgId: string,
  loginId: string,
  db: Db = sql
): Promise<UserRow | null> {
  const [u] = await selectUsers(
    sql`u.organization_id = ${orgId} and u.login_id = ${loginId}`,
    undefined,
    db
  );
  return u ?? null;
}

/** Employee of the company with this id, or null. */
export async function findUserById(
  orgId: string,
  userId: number,
  db: Db = sql
): Promise<UserRow | null> {
  const [u] = await selectUsers(
    sql`u.organization_id = ${orgId} and u.id = ${userId}`,
    undefined,
    db
  );
  return u ?? null;
}

/** Employees of the company with these ids (unknown or foreign ids are left out), ordered by id. */
export async function findUsersByIds(
  orgId: string,
  ids: number[],
  db: Db = sql
): Promise<UserRow[]> {
  if (ids.length === 0) return [];
  return selectUsers(
    sql`u.organization_id = ${orgId} and u.id in ${sql(ids)}`,
    sql`u.id`,
    db
  );
}

/** findAllByLoginIdInAndOrganization_Id. */
export async function findUsersByLoginIds(
  orgId: string,
  loginIds: string[],
  db: Db = sql
): Promise<UserRow[]> {
  if (loginIds.length === 0) return [];
  return selectUsers(
    sql`u.organization_id = ${orgId} and u.login_id in ${sql(loginIds)}`,
    sql`u.id`,
    db
  );
}

/** findByOrganization_IdOrderByIdDesc: every employee of the company (active or not), newest first. */
export async function listCompanyUsers(
  orgId: string,
  db: Db = sql
): Promise<UserRow[]> {
  return selectUsers(sql`u.organization_id = ${orgId}`, sql`u.id desc`, db);
}

/**
 * findByOrganizationIdAndActiveStatus: active employees ('Y'), never-edited first, then by department
 * name (no department last), then most recently updated.
 */
export async function listActiveCompanyUsers(
  orgId: string,
  db: Db = sql
): Promise<UserRow[]> {
  return selectUsers(
    sql`u.organization_id = ${orgId} and u.active_status = 'Y'`,
    sql`(case when u.updated_by is null then 0 else 1 end) asc, d.name asc nulls last, u.update_at desc`,
    db
  );
}

/** Internal (scheduled jobs that already work per company): user by id with no company check, or null. */
export async function findUserByIdAnyCompany(
  userId: number,
  db: Db = sql
): Promise<UserRow | null> {
  const [u] = await selectUsers(sql`u.id = ${userId}`, undefined, db);
  return u ?? null;
}

/** Login ids are unique across companies (isUserExist). */
export async function isUserExist(
  loginId: string,
  db: Db = sql
): Promise<boolean> {
  const [r] = await db`select 1 from users where login_id = ${loginId} limit 1`;
  return !!r;
}

/** getUserIdByLoginId (any company; login ids are unique). */
export async function getUserIdByLoginId(
  loginId: string,
  db: Db = sql
): Promise<number | null> {
  const [r] =
    await db`select id from users where login_id = ${loginId} order by id limit 1`;
  return r?.id ?? null;
}

/** UserRole {roles} of the employee, or null. */
export async function getUserRole(
  loginId: string,
  organizationId: string,
  db: Db = sql
) {
  const u = await findUserByLoginId(organizationId, loginId, db);
  return u ? { roles: sortRoles(u.roles) } : null;
}

/** Distinct non-empty positions of the company, A-Z. */
export async function getAllPositions(
  p: Principal,
  db: Db = sql
): Promise<string[]> {
  const rows = await db`
    select distinct position from users
    where organization_id = ${myOrgId(
      p
    )} and position is not null and position <> ''
    order by position asc`;
  return rows.map((r) => r.position as string);
}

/** Distinct roles held in the company. */
export async function getAllUniqueRoles(
  p: Principal,
  db: Db = sql
): Promise<Role[]> {
  const rows = await db`
    select distinct r.role from user_roles r join users u on u.id = r.user_id
    where u.organization_id = ${myOrgId(p)} and r.role is not null`;
  return sortRoles(rows.map((r) => r.role as Role));
}

// ------------------------------------------------------------------ writes

/** Replaces users.roles (user_roles rows) of one employee. Caller handles company checks. */
export async function setUserRoles(
  userId: number,
  roles: Iterable<Role>,
  db: Db = sql
): Promise<void> {
  await db`delete from user_roles where user_id = ${userId}`;
  const list = sortRoles(roles);
  if (list.length) {
    await db`insert into user_roles ${db(
      list.map((role) => ({ userId, role })),
      'userId',
      'role'
    )}`;
  }
}

/**
 * updateRole: gives these employees (of the signed-in user's company) exactly these roles.
 * 404 "User not found" when none match; 400 when the company would lose its last active HR admin.
 */
export async function updateRole(
  p: Principal,
  loginIds: string[],
  roles: Role[] | null
): Promise<UserDto[]> {
  const me = await loadCurrentUser(p);
  const orgId = myOrgId(p);
  return sql.begin(async (tx) => {
    const users = await findUsersByLoginIds(orgId, loginIds, tx);
    if (users.length === 0) throw notFound('User not found');
    if (!roles || !roles.includes('HR_ADMIN')) {
      const changing = new Set(users.map((u) => u.id));
      const [left] = await tx`
        select 1 from users u join user_roles r on r.user_id = u.id
        where u.organization_id = ${orgId} and r.role = 'HR_ADMIN'
          and upper(coalesce(u.active_status, 'Y')) = 'Y' and u.id not in ${tx([
            ...changing
          ])} limit 1`;
      if (!left) throw badRequest('The company needs at least one HR admin.');
    }
    const today = todayLocal();
    for (const u of users) {
      await setUserRoles(u.id, roles ?? [], tx);
      await tx`update users set updated_by = ${me.id}, update_at = ${today} where id = ${u.id}`;
    }
    const saved = await findUsersByIds(
      orgId,
      users.map((u) => u.id),
      tx
    );
    const byId = new Map(saved.map((u) => [u.id, u]));
    return Promise.all(users.map((u) => convertUserToUserDTO(byId.get(u.id)!)));
  });
}

/** UserDto with managerUserDto filled from the employee's assigned managers (toUserInfoDto). */
export async function toUserInfoDto(
  user: UserRow,
  db: Db = sql
): Promise<UserDto> {
  const dto = await convertUserToUserDTO(user);
  dto.managerUserDto = {
    userId: user.id,
    userName: user.name,
    loginId: user.loginId,
    managers: await getAllManagers(user.id, db)
  };
  return dto;
}

/** getAllUser: active employees of the signed-in HR admin's company with their managers (403 for non-HR). */
export async function getAllUser(p: Principal): Promise<UserDto[]> {
  const me = await loadCurrentUser(p);
  if (!hasRole(me, 'HR_ADMIN')) {
    throw forbidden(
      'Only users with HR role (or HR + Manager) can get all users.'
    );
  }
  if (!me.organizationId) return [];
  const users = await listActiveCompanyUsers(me.organizationId);
  return Promise.all(users.map((u) => toUserInfoDto(u)));
}

/** Employee info for request handlers: only employees of the signed-in user's company (404 otherwise). */
export async function getOwnUserInfo(
  p: Principal,
  userId: number
): Promise<UserDto> {
  return toUserInfoDto(await ownUserById(p, userId));
}

/** Internal use (jobs that already work per company): no company check; 404 "User not found". */
export async function getUserInfo(userId: number): Promise<UserDto> {
  const u = await findUserByIdAnyCompany(userId);
  if (!u) throw notFound('User not found');
  return toUserInfoDto(u);
}

/**
 * getAllUserHasRole: employees of the company with this role, each with their user_manager rows
 * (enabled rows only, level 1 first: first one "first-manager", last one "second-manager", others "other").
 */
export async function getAllUserHasRole(
  p: Principal,
  role: Role
): Promise<UserDto[]> {
  const orgId = myOrgId(p);
  const users = await selectUsers(
    sql`u.organization_id = ${orgId} and exists (select 1 from user_roles r where r.user_id = u.id and r.role = ${role})`,
    sql`u.id`
  );
  if (users.length === 0) return [];
  const rels = await sql`
    select um.user_id, m.id as manager_id, m.name as manager_name, m.login_id
    from user_manager um join users m on m.id = um.manager_id
    where um.user_id in ${sql(users.map((u) => u.id))} and um.enabled = true
    order by coalesce(um.manager_level, 1), um.id`;
  const byUser = new Map<number, typeof rels>();
  for (const r of rels) {
    const l = byUser.get(r.userId) ?? ([] as unknown as typeof rels);
    l.push(r);
    byUser.set(r.userId, l);
  }
  return Promise.all(
    users.map(async (u) => {
      const list = byUser.get(u.id) ?? [];
      const managers: ManagerDto[] = list.map((m, i) => ({
        managerId: m.managerId,
        managerName: m.managerName,
        loginId: m.loginId,
        level: null,
        relationshipType:
          i === 0
            ? 'first-manager'
            : i === list.length - 1
            ? 'second-manager'
            : 'other'
      }));
      const dto = await convertUserToUserDTO(u);
      dto.managerUserDto = {
        userId: u.id,
        userName: u.name,
        loginId: u.loginId,
        managers
      };
      return dto;
    })
  );
}

/** Body of UserUpdateDto (employee module). */
export interface UserUpdateInput {
  name?: string | null;
  fullName?: string | null;
  email?: string | null;
  phone?: string | null;
  position?: string | null;
  departmentId?: number | null;
  default_work_id?: number | null;
}

/** updateUser: an admin edits an employee of their company. */
export async function updateUser(
  p: Principal,
  userId: number,
  input: UserUpdateInput
): Promise<UserDto> {
  const orgId = myOrgId(p);
  return sql.begin(async (tx) => {
    const user = await findUserById(orgId, userId, tx);
    if (!user) throw serverError('User not found');
    let departmentId = user.departmentId;
    let hourSetId = user.defaultWorkHourSetId;
    if (input.departmentId != null) {
      const [d] =
        await tx`select id from department where id = ${input.departmentId} and organization_id = ${orgId}`;
      if (!d) throw notFound('Department not found');
      departmentId = d.id;
    }
    if (input.default_work_id != null) {
      const [h] =
        await tx`select id from seting_hours where id = ${input.default_work_id} and org_id = ${user.organizationId}`;
      if (!h) throw notFound('DefaultWorkHour_id not found');
      hourSetId = h.id;
    }
    await tx`
      update users set name = ${input.name ?? null}, full_name = ${
        input.fullName ?? null
      },
        email = ${input.email ?? null}, phone = ${
          input.phone ?? null
        }, position = ${input.position ?? null},
        department_id = ${departmentId}, default_work_hour_set_id = ${hourSetId}
      where id = ${userId} and organization_id = ${orgId}`;
    return convertUserToUserDTO((await findUserById(orgId, userId, tx))!);
  });
}

/** KosignUserDTO (the approved sign-up as the old directory sent it). */
export interface KosignUserInput {
  userId: string;
  flnm?: string | null;
  activeStatus: string;
  eml?: string | null;
  clph_NO?: string | null;
  prfl_PHTG?: string | null;
  jbcl_NM?: string | null;
  emp_NO?: string | null;
  dvsn_CD?: string | null;
  etr_DT?: string | null;
}

/**
 * insertUserApproved: creates (or re-activates) an employee of the signed-in admin's company from an
 * approved sign-up, with the company's default work hours and this year's leave balances.
 * Returns the users row.
 */
export async function insertUserApproved(
  p: Principal,
  k: KosignUserInput
): Promise<UserRow> {
  const orgId = myOrgId(p);
  return sql.begin(async (tx) => {
    const [existing] =
      await tx`select id, organization_id, active_status from users where login_id = ${k.userId} order by id limit 1`;
    if (existing) {
      if (existing.organizationId !== orgId)
        throw conflict('This login ID is already in use.');
      let status = 'N';
      if ((k.activeStatus ?? '').toUpperCase() === 'Y') {
        if ((existing.activeStatus ?? '').toUpperCase() === 'N') {
          const [org] =
            await tx`select id, employee_limit from organization where id = ${orgId}`;
          await assertRoomForOneMore(org as any, tx);
        }
        status = 'Y';
      }
      await tx`update users set active_status = ${status} where id = ${existing.id}`;
      return (await findUserById(orgId, existing.id, tx))!;
    }

    const [org] =
      await tx`select id, employee_limit from organization where id = ${orgId}`;
    if (!org) throw serverError('Organization not found: ' + orgId);
    await assertRoomForOneMore(org as any, tx);
    const [dept] = await tx`
      select id, name, parent_department_code from department
      where department_code = ${
        k.dvsn_CD ?? null
      } and organization_id = ${orgId} order by id limit 1`;
    if (!dept) throw serverError('Department not found for code: ' + k.dvsn_CD);

    let hiredDate: string | null = null;
    if (k.etr_DT != null && k.etr_DT.trim() !== '') {
      const m = /^(\d{4})(\d{2})(\d{2})$/.exec(k.etr_DT);
      const valid =
        m &&
        !Number.isNaN(Date.parse(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`)) &&
        new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`).getUTCDate() ===
          Number(m[3]);
      if (!valid) throw badRequest('Invalid hire date format: ' + k.etr_DT);
      hiredDate = `${m![1]}-${m![2]}-${m![3]}`;
    }

    const hours = await defaultHourSet(orgId, tx);
    // Java looked up the new (unsaved) user's manager, which is always null: new employees get USER.
    const roles: Role[] = ['USER'];
    const [created] = await tx`
      insert into users ${tx(
        {
          loginId: k.userId,
          fullName: k.flnm ?? null,
          activeStatus: k.activeStatus,
          name: k.flnm ?? null,
          email: k.eml ?? null,
          phone: k.clph_NO ?? null,
          profilePhoto: k.prfl_PHTG ?? null,
          position: k.jbcl_NM ?? null,
          organizationId: orgId,
          internalId: k.emp_NO ?? null,
          departmentId: dept.id,
          jobType:
            dept.parentDepartmentCode === 'GENERAL MANAGEMENT'
              ? 'NON_SW'
              : 'SW',
          availableChecking: 'N',
          multiDevices: 'OFF',
          hiredDate,
          defaultWorkHourSetId: hours.id
        },
        'loginId',
        'fullName',
        'activeStatus',
        'name',
        'email',
        'phone',
        'profilePhoto',
        'position',
        'organizationId',
        'internalId',
        'departmentId',
        'jobType',
        'availableChecking',
        'multiDevices',
        'hiredDate',
        'defaultWorkHourSetId'
      )} returning id`;
    await setUserRoles(created.id, roles, tx);

    const partTime = hours.workHourSet?.workType === 'PART_TIME';
    const year = getCurrentYear();
    for (const type of await leaveTypesFor(orgId, tx)) {
      const [has] = await tx`
        select 1 from leave_balance where user_id = ${created.id} and leave_type_id = ${type.id} and year = ${year}`;
      if (has) continue;
      // Java set the (detached) type's default to 12 for part-timers, but defaultDays prefers the company's
      // own setting when there is one; same here.
      const days = await defaultDays(
        orgId,
        partTime ? { ...type, defaultBalanceDay: 12.0 } : type,
        tx
      );
      await tx`
        insert into leave_balance (balance_day, year, leave_type_id, user_id)
        values (${days}, ${year}, ${type.id}, ${created.id})`;
    }
    return (await findUserById(orgId, created.id, tx))!;
  });
}

/** removeUserByUpdateActiveStatus: turns an employee off and removes their devices. */
export async function removeUserByUpdateActiveStatus(
  p: Principal,
  loginId: string
): Promise<void> {
  const orgId = myOrgId(p);
  await sql.begin(async (tx) => {
    const [u] =
      await tx`select id from users where login_id = ${loginId} and organization_id = ${orgId}`;
    if (!u) throw notFound('User not found with loginId: ' + loginId);
    await tx`update users set active_status = 'N', available_checking = 'N' where id = ${u.id}`;
    await tx`delete from device_session where user_id = ${u.id}`;
  });
}

/** updateAvailableChecking: Y/y/N/n only (400 otherwise). Returns the User entity JSON. */
export async function updateAvailableChecking(
  p: Principal,
  userId: number,
  availableChecking: string | null
) {
  const user = await ownUserById(p, userId);
  const v = normalizeAvailableChecking(availableChecking);
  await sql`update users set available_checking = ${v} where id = ${user.id}`;
  return userEntityJson({ ...user, availableChecking: v });
}

function normalizeAvailableChecking(input: string | null): 'Y' | 'N' {
  if (input == null || input.trim() === '') {
    throw badRequest('Available checking value cannot be null or empty');
  }
  const n = input.trim().toUpperCase();
  if (n === 'Y' || n === 'N') return n;
  throw badRequest('Invalid available checking value. Must be Y, y, N, or n');
}

/**
 * updateMultiDevice: ON activates every pending/inactive device; OFF keeps only the most recently
 * created device (ACTIVE) and removes the others. Then emails the employee (failures are logged).
 */
export async function updateMultiDevice(
  p: Principal,
  userId: number,
  multiDevice: MultiDevice
): Promise<UserDto> {
  const user = await ownUserById(p, userId);
  if (multiDevice !== 'ON' && multiDevice !== 'OFF')
    throw badRequest('Invalid multi-device value.');
  await sql.begin(async (tx) => {
    await tx`update users set multi_devices = ${multiDevice} where id = ${user.id}`;
    if (multiDevice === 'ON') {
      await tx`update device_session set status = 'ACTIVE' where user_id = ${user.id} and status in ('PENDING', 'INACTIVE')`;
    } else {
      const [keep] = await tx`
        select id from device_session where user_id = ${user.id}
        order by created_at desc nulls last, id desc limit 1`;
      if (keep) {
        await tx`update device_session set status = 'ACTIVE' where id = ${keep.id}`;
        await tx`delete from device_session where user_id = ${user.id} and id <> ${keep.id}`;
      }
    }
  });
  const updated = (await findUserById(user.organizationId!, user.id))!;
  await runSafely('multi-device email', () =>
    sendHtmlEmail(
      updated.email && updated.email.trim() !== '' ? updated.email : null,
      '[E-HRMS] Multi-device setting updated to ' + multiDevice,
      'email/multi-device-setting-changed',
      { userFullName: updated.fullName, multiDevice }
    )
  );
  return convertUserToUserDTO(updated);
}

/** syncUsersDaily: the Java job body is commented out (it synced from the old directory); nothing to do. */
export async function syncUsersDaily(): Promise<void> {
  // intentionally empty, like the Spring job
}
