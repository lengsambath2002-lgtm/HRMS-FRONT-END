import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import { badRequest, conflict, forbidden, notFound } from '../http';
import { todayLocal } from '../time';
import {
  hasRole,
  loadOrganization,
  selectUsers,
  type UserRow
} from '../core/user-model';
import {
  loadCurrentUser,
  listCompanyUsers,
  removeUserByUpdateActiveStatus,
  setUserRoles
} from '../core/user-service';
import {
  assign,
  ensureDefaultRoles,
  listRoles,
  resolver,
  roleOf,
  type CompanyRole
} from '../core/role-service';
import { assertRoomForOneMore } from '../core/plan-limits';
import {
  defaultDays,
  defaultHourSet,
  leaveTypesFor
} from '../core/company-settings';
import { getCurrentYear } from '../core/date-utils';
import { defaultCode } from '../overtime/job-type-service';
import { addToStartedMonths } from '../overtime/overtime-balance-service';
import { start as startAssignment } from '../org/assignment-service';
import {
  createLoginForEmployee as createLogin_,
  loginStatuses,
  syncAccountProfile
} from './account-bridge';

/**
 * Port of employee/service/EmployeeService: employee records of the signed-in HR admin's company — list,
 * add (with a login and an emailed temporary password), edit, deactivate and reactivate.
 */

const USER_ID_PATTERN = /^[A-Za-z0-9._@-]{3,100}$/;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type Body = Record<string, unknown>;

/** Columns applyEditableFields may set (camelCase → snake_case by the sql transform). */
interface Patch {
  phone?: string | null;
  position?: string | null;
  internalId?: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  hiredDate?: string | null;
  departmentId?: number;
  departmentName?: string;
}

// ------------------------------------------------------------------ endpoints

/** GET /admin/employees?q&status&departmentId */
export async function list(
  p: Principal,
  query: string | null,
  status: string | null,
  departmentId: number | null
) {
  const hr = await requireHr(p);
  const orgId = hr.organizationId!;
  const logins = await loginStatuses(orgId);
  const roleOfUser = await resolver(orgId);
  const q = query == null ? '' : query.trim().toLowerCase();
  return (await listCompanyUsers(orgId))
    .filter(
      (u) =>
        isBlank(status) ||
        status!.toLowerCase() === nvl(u.activeStatus, 'Y').toLowerCase()
    )
    .filter(
      (u) =>
        departmentId == null ||
        (u.department != null && u.department.id === departmentId)
    )
    .filter(
      (u) =>
        q === '' ||
        contains(u.fullName, q) ||
        contains(u.name, q) ||
        contains(u.loginId, q) ||
        contains(u.email, q) ||
        contains(u.internalId, q) ||
        contains(u.position, q)
    )
    .map((u) => ({ ...view(u, logins, roleOfUser(u)), self: u.id === hr.id }));
}

/**
 * POST /admin/employees: HR adds an employee directly; a login is created and its temporary password emailed.
 * With createLogin: false the employee is added without a login (and the email is optional): HR adds the email
 * later and uses POST /admin/employees/{id}/login. Used for bulk imports where emails are not known yet.
 */
export async function create(p: Principal, body: Body) {
  const hr = await requireHr(p);
  const orgId = hr.organizationId!;

  const userId = required(text(body, 'userId'), 'Login ID');
  if (!USER_ID_PATTERN.test(userId)) {
    throw badRequest(
      'Login ID must be 3-100 characters: letters, numbers, . _ - @'
    );
  }
  await assertLoginIdAvailable(userId, orgId);
  const fullName = required(text(body, 'fullName'), 'Full name');
  const withLogin = body.createLogin !== false;
  const email = emailOf(text(body, 'email'), withLogin);

  const created = await sql.begin(async (tx) => {
    const company = await loadOrganization(orgId, tx);
    await assertRoomForOneMore(
      company ? { id: company.id, employeeLimit: company.employeeLimit } : null,
      tx
    );
    const patch = await editableFields(orgId, body, true, tx);
    const jobType = await defaultCode(orgId, tx);
    const hours = await defaultHourSet(orgId, tx);
    const row = {
      loginId: userId,
      organizationId: orgId,
      fullName,
      name: fullName,
      email,
      activeStatus: 'Y',
      availableChecking: 'N',
      multiDevices: 'OFF',
      jobType,
      defaultWorkHourSetId: hours.id,
      phone: patch.phone ?? null,
      position: patch.position ?? null,
      internalId: patch.internalId ?? null,
      gender: patch.gender ?? null,
      dateOfBirth: patch.dateOfBirth ?? null,
      hiredDate: patch.hiredDate ?? null,
      departmentId: patch.departmentId ?? null,
      updatedBy: hr.id,
      updateAt: todayLocal()
    };
    const [ins] = await tx`
      insert into users ${tx(
        row,
        'loginId',
        'organizationId',
        'fullName',
        'name',
        'email',
        'activeStatus',
        'availableChecking',
        'multiDevices',
        'jobType',
        'defaultWorkHourSetId',
        'phone',
        'position',
        'internalId',
        'gender',
        'dateOfBirth',
        'hiredDate',
        'departmentId',
        'updatedBy',
        'updateAt'
      )} returning id`;
    const id = Number(ins.id);
    await setUserRoles(id, ['USER'], tx);
    const subject = {
      id,
      organizationId: orgId,
      companyRoleId: null,
      roles: ['USER' as const]
    };
    await assignRoleFromBody(subject, body, true, tx);

    await initializeLeaveBalances(id, orgId, tx);
    await addToStartedMonths(
      { id, loginId: userId, organizationId: orgId, jobType },
      tx
    ); // join overtime months already started
    await startAssignment(orgId, id, tx);
    const user = (await selectUsers(tx`u.id = ${id}`, undefined, tx))[0];
    const login = withLogin ? await createLogin_(user, tx) : null;
    return { user, login };
  });

  // the temporary password is emailed only after the commit
  if (created.login) await created.login.mail();
  const result: Record<string, unknown> = {
    ...view(created.user, new Map(), await roleOf(created.user))
  };
  result.login = created.login ? created.login.result : null;
  return result;
}

/** PUT /admin/employees/{id} */
export async function update(p: Principal, id: number, body: Body) {
  const hr = await requireHr(p);
  const orgId = hr.organizationId!;
  const saved = await sql.begin(async (tx) => {
    const user = await findInMyCompany(orgId, id, tx);
    const set: Record<string, unknown> = {};
    if ('fullName' in body) {
      const n = required(text(body, 'fullName'), 'Full name');
      set.fullName = n;
      set.name = n;
    }
    if ('email' in body) set.email = emailOf(text(body, 'email'), true);
    const patch = await editableFields(orgId, body, false, tx);
    for (const k of [
      'phone',
      'position',
      'internalId',
      'gender',
      'dateOfBirth',
      'hiredDate',
      'departmentId'
    ] as const) {
      if (k in patch) set[k] = patch[k];
    }
    await assignRoleFromBody(user, body, false, tx);
    set.updatedBy = hr.id;
    set.updateAt = todayLocal();
    await tx`update users set ${tx(set, ...Object.keys(set))} where id = ${
      user.id
    }`;
    const fresh = (await selectUsers(tx`u.id = ${user.id}`, undefined, tx))[0];
    await syncAccountProfile(fresh, null, tx);
    return fresh;
  });
  return view(saved, await loginStatuses(orgId), await roleOf(saved));
}

/** POST /admin/employees/{id}/deactivate | activate. Deactivated employees cannot sign in. */
export async function setActive(p: Principal, id: number, active: boolean) {
  const hr = await requireHr(p);
  const orgId = hr.organizationId!;
  const saved = await sql.begin(async (tx) => {
    const user = await findInMyCompany(orgId, id, tx);
    if (!active && user.id === hr.id)
      throw badRequest('You cannot deactivate yourself.');
    // the company must keep at least one active HR admin, or nobody could manage it any more
    if (!active && hasRole(user, 'HR_ADMIN')) {
      const others = (await listCompanyUsers(orgId, tx)).filter(
        (u) =>
          u.id !== user.id && nvl(u.activeStatus, 'Y').toUpperCase() === 'Y'
      );
      if (!others.some((u) => hasRole(u, 'HR_ADMIN'))) {
        throw badRequest(
          "This is the company's last HR admin. Make someone else HR admin first."
        );
      }
    }
    if (active && (user.activeStatus ?? '').toUpperCase() === 'N') {
      const company = await loadOrganization(orgId, tx);
      await assertRoomForOneMore(
        company
          ? { id: company.id, employeeLimit: company.employeeLimit }
          : null,
        tx
      );
    }
    await tx`
      update users set active_status = ${active ? 'Y' : 'N'}, updated_by = ${
        hr.id
      }, update_at = ${todayLocal()}
      where id = ${user.id}`;
    const fresh = (await selectUsers(tx`u.id = ${user.id}`, undefined, tx))[0];
    await syncAccountProfile(fresh, null, tx);
    return fresh;
  });
  return view(saved, await loginStatuses(orgId), await roleOf(saved));
}

/**
 * PUT /admin/user_management/users/{loginId}/remove: the same checks as deactivating (not yourself, not the
 * company's last HR admin), then the employee is taken off check-in and their devices are removed.
 */
export async function removeByLoginId(
  p: Principal,
  loginId: string
): Promise<void> {
  const hr = await requireHr(p);
  const [u] =
    await sql`select id from users where login_id = ${loginId} and organization_id = ${hr.organizationId}`;
  if (!u) throw notFound('Employee not found.');
  await setActive(p, Number(u.id), false);
  await removeUserByUpdateActiveStatus(p, loginId);
}

/** POST /admin/employees/{id}/login: a login with a temporary password for an employee that has none. */
export async function createLogin(p: Principal, id: number) {
  const hr = await requireHr(p);
  const user = await findInMyCompany(hr.organizationId!, id);
  if (nvl(user.activeStatus, 'Y').toUpperCase() !== 'Y')
    throw badRequest('Reactivate the employee first.');
  return (await createLogin_(user)).result;
}

// ------------------------------------------------------------------ helpers

async function editableFields(
  orgId: string,
  body: Body,
  creating: boolean,
  db: Db
): Promise<Patch> {
  const p: Patch = {};
  if ('phone' in body) p.phone = trimToNull(text(body, 'phone'));
  if ('position' in body) p.position = trimToNull(text(body, 'position'));
  if ('employeeNo' in body) p.internalId = trimToNull(text(body, 'employeeNo'));
  if ('gender' in body) p.gender = trimToNull(text(body, 'gender'));
  if ('dateOfBirth' in body)
    p.dateOfBirth = trimToNull(text(body, 'dateOfBirth'));
  if ('hiredDate' in body) {
    const d = trimToNull(text(body, 'hiredDate'));
    if (d != null && !isIsoDate(d))
      throw badRequest('Hired date must look like 2026-01-31.');
    p.hiredDate = d;
  }
  if ('departmentId' in body || creating) {
    const raw = body.departmentId;
    if (raw == null || String(raw).trim() === '')
      throw badRequest('Department is required.');
    const s = String(raw).trim();
    if (!/^-?\d+$/.test(s)) throw badRequest('Unknown department.');
    const [d] = await db`select id, name from department where id = ${Number(
      s
    )} and organization_id = ${orgId}`;
    if (!d) throw badRequest('Unknown department.');
    p.departmentId = Number(d.id);
    p.departmentName = d.name;
  }
  delete p.departmentName;
  return p;
}

/** roleId from the body, or (creating) the company's built-in Employee role. Saves it (core assign writes). */
async function assignRoleFromBody(
  user: {
    id: number;
    organizationId: string | null;
    companyRoleId: number | null;
    roles: any;
  },
  body: Body,
  creating: boolean,
  db: Db
): Promise<void> {
  const roleId = body.roleId;
  if (roleId != null && String(roleId).trim() !== '') {
    const s = String(roleId).trim();
    if (!/^-?\d+$/.test(s)) throw badRequest('Unknown role.');
    await assign(user, Number(s), db);
  } else if (creating) {
    await ensureDefaultRoles(user.organizationId!, db);
    const employee = (await listRoles(user.organizationId!, db)).find(
      (r) => r.system && r.baseRole === 'USER'
    );
    if (employee) await assign(user, employee.id, db);
  }
}

function view(
  u: UserRow,
  logins: Map<string, string>,
  role: CompanyRole | null
) {
  const m: Record<string, unknown> = {
    id: u.id,
    userId: u.loginId,
    fullName: nvl(u.fullName, u.name),
    email: u.email,
    phone: u.phone,
    position: u.position,
    employeeNo: u.internalId,
    gender: u.gender,
    dateOfBirth: u.dateOfBirth,
    hiredDate: u.hiredDate,
    profilePhoto: u.profilePhoto
  };
  if (u.department) {
    m.departmentId = u.department.id;
    m.departmentName = u.department.name;
  }
  m.roleId = role ? role.id : null;
  m.roleName = role ? role.name : null;
  m.baseRole = role ? role.baseRole : null;
  m.activeStatus = nvl(u.activeStatus, 'Y');
  m.loginStatus =
    u.loginId == null
      ? 'NO_LOGIN'
      : logins.get(u.loginId.toLowerCase()) ?? 'NO_LOGIN';
  m.updatedAt = u.updatedAt;
  return m;
}

/** Signed-in HR admin (403 "Only HR admins can manage employees." / "Your account has no company."). */
async function requireHr(p: Principal): Promise<UserRow> {
  const me = await loadCurrentUser(p);
  if (!hasRole(me, 'HR_ADMIN'))
    throw forbidden('Only HR admins can manage employees.');
  if (!me.organizationId) throw forbidden('Your account has no company.');
  return me;
}

async function findInMyCompany(
  orgId: string,
  id: number,
  db: Db = sql
): Promise<UserRow> {
  const [u] = await selectUsers(
    sql`u.id = ${id} and u.organization_id = ${orgId}`,
    undefined,
    db
  );
  if (!u) throw notFound('Employee not found.');
  return u;
}

/** Balances of the current year for every leave type, with the period HR generated for colleagues (if any). */
async function initializeLeaveBalances(
  userId: number,
  orgId: string,
  db: Db
): Promise<void> {
  const year = getCurrentYear();
  const [period] = await db`
    select b.valid_from, b.valid_until from leave_balance b join users u on u.id = b.user_id
    where b.year = ${year} and u.organization_id = ${orgId} and b.valid_until is not null
    order by b.id limit 1`;
  for (const type of await leaveTypesFor(orgId, db)) {
    const days = await defaultDays(orgId, type, db);
    await db`
      insert into leave_balance (user_id, leave_type_id, year, valid_from, valid_until, balance_day)
      values (${userId}, ${type.id}, ${year}, ${period?.validFrom ?? null}, ${
        period?.validUntil ?? null
      }, ${days})`;
  }
}

/**
 * SignupService.assertLoginIdAvailable (read-only port; the auth module owns sign-up): login ids are unique
 * across companies; a REMOVED account of this company may be reused.
 */
async function assertLoginIdAvailable(
  userId: string,
  orgId: string,
  db: Db = sql
): Promise<void> {
  const [taken] =
    await db`select 1 from users where lower(login_id) = lower(${userId}) limit 1`;
  if (taken)
    throw conflict('This ID is already taken. Choose another ID, or sign in.');
  const accounts =
    await db`select org_id, request_status from auth_account where lower(user_id) = lower(${userId})`;
  for (const a of accounts) {
    if (a.requestStatus === 'REMOVED' && a.orgId === orgId) continue;
    throw conflict(
      a.requestStatus === 'PENDING' && a.orgId === orgId
        ? 'A sign-up request for this ID is already waiting for HR approval.'
        : 'This ID is already taken. Choose another ID, or sign in.'
    );
  }
}

function emailOf(e: string | null, isRequired: boolean): string | null {
  if (isBlank(e)) {
    if (isRequired)
      throw badRequest(
        'Email is required (the temporary password is sent there).'
      );
    return null;
  }
  const v = e!.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(v)) throw badRequest('Email is not valid.');
  return v;
}

function text(body: Body, key: string): string | null {
  const v = body[key];
  return v == null
    ? null
    : typeof v === 'object'
    ? JSON.stringify(v)
    : String(v);
}

const contains = (s: string | null | undefined, q: string) =>
  s != null && s.toLowerCase().includes(q);

function required(v: string | null, label: string): string {
  if (isBlank(v)) throw badRequest(`${label} is required.`);
  return v!.trim();
}

const isBlank = (s: string | null | undefined) => s == null || s.trim() === '';
const trimToNull = (s: string | null) => (isBlank(s) ? null : s!.trim());
const nvl = <T extends string | null>(
  a: string | null | undefined,
  b: T
): string | T => (isBlank(a) ? b : a!);

function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
