import 'server-only';
import { sql, type Db } from '../db';
import type { Principal } from '../auth';
import {
  ApiError,
  badRequest,
  conflict,
  forbidden,
  notFound,
  unauthorized
} from '../http';
import { nowLocal, todayLocal } from '../time';
import { hasRole, isActiveUser, type Role, type UserRow } from './user-model';
import {
  findUserByLoginId,
  findUsersByLoginIds,
  listCompanyUsers,
  loadCurrentUser,
  setUserRoles
} from './user-service';

/**
 * Port of employee/service/RoleService: company-defined roles (company_role + company_role_permission).
 * Each company has four built-in roles (is_system); a user's users.roles always mirror their role's
 * base_role, so the built-in checks keep working.
 */

/** Management areas a role can be given, in menu order. key -> label. */
export const PERMISSIONS: ReadonlyArray<readonly [string, string]> = [
  ['leave.manage', 'Manage leave requests'],
  ['overtime.manage', 'Manage overtime requests'],
  ['attendance.manage', 'Manage attendance'],
  ['leave.policy', 'Leave operations (balances & entitlements)'],
  ['overtime.policy', 'Overtime operations (balances & working days)'],
  [
    'attendance.policy',
    'Attendance operations (schedules, locations, check-in methods)'
  ],
  ['employees.manage', 'Employee management'],
  ['users.manage', 'User management (sign-ups, logins, locks)'],
  ['departments.manage', 'Organization structure (units, heads)'],
  ['jobs.manage', 'Job levels, career grades & positions'],
  ['workflows.manage', 'Approval workflows & delegations'],
  ['roles.manage', 'Roles & permissions'],
  ['holidays.manage', 'Holidays & company events (calendar)'],
  ['policies.manage', 'Company policies (write & publish)'],
  [
    'board.manage',
    'Board (add and set up boards, write, pin & hide posts, see who read them)'
  ],
  ['settings.manage', 'Company settings (profile, sign-in)']
];
export const PERMISSION_KEYS: string[] = PERMISSIONS.map(([k]) => k);
const KNOWN = new Set(PERMISSION_KEYS);
const MANAGER_DEFAULT = [
  'leave.manage',
  'overtime.manage',
  'attendance.manage'
];
/** Permissions removed from the product; skipped when a role is saved or read. */
export const LEGACY_PERMISSIONS = new Set(['devices.manage']);

export type DataScope = 'COMPANY' | 'UNIT_TREE' | 'OWN_UNIT' | 'SELF';
const DATA_SCOPES: DataScope[] = ['COMPANY', 'UNIT_TREE', 'OWN_UNIT', 'SELF'];
const BASE_ROLES: Role[] = ['MANAGER_ADMIN', 'HR_ADMIN', 'USER', 'CEO'];

export interface CompanyRole {
  id: number;
  orgId: string;
  name: string;
  description: string | null;
  baseRole: Role;
  /** stored permissions (may include legacy keys), catalog order first */
  permissions: string[];
  system: boolean;
  /** null = the default of its access level */
  dataScope: DataScope | null;
  createdAt: string | null;
  updatedAt: string | null;
}

/** The fields of a user that role resolution reads. */
export type RoleSubject = Pick<
  UserRow,
  'id' | 'organizationId' | 'companyRoleId'
> & { roles: Role[] | Set<Role> };

/** CompanyRole.effectiveScope(): the reach of the role, defaulting by access level. */
export function effectiveScope(
  r: Pick<CompanyRole, 'baseRole' | 'dataScope'>
): DataScope {
  if (r.baseRole === 'HR_ADMIN' || r.baseRole === 'CEO')
    return r.dataScope ?? 'COMPANY';
  if (r.dataScope != null) return r.dataScope;
  return r.baseRole === 'MANAGER_ADMIN' ? 'UNIT_TREE' : 'SELF';
}

/** baseOf(user): HR_ADMIN > CEO > MANAGER_ADMIN > USER. */
export function baseOf(u: {
  roles: Role[] | Set<Role> | null | undefined;
}): Role {
  if (hasRole(u as any, 'HR_ADMIN')) return 'HR_ADMIN';
  if (hasRole(u as any, 'CEO')) return 'CEO';
  if (hasRole(u as any, 'MANAGER_ADMIN')) return 'MANAGER_ADMIN';
  return 'USER';
}

function orderPermissions(perms: string[]): string[] {
  const set = new Set(perms);
  return [
    ...PERMISSION_KEYS.filter((k) => set.has(k)),
    ...perms.filter((k) => !KNOWN.has(k))
  ];
}

/** Stored permissions that still exist (old ones left in the database are skipped). */
export function known(perms: string[] | null | undefined): string[] {
  return (perms ?? []).filter((k) => KNOWN.has(k));
}

async function selectRoles(where: unknown, db: Db): Promise<CompanyRole[]> {
  const rows = await db`
    select cr.id, cr.org_id, cr.name, cr.description, cr.base_role, cr.is_system as system, cr.data_scope,
           cr.created_at, cr.updated_at,
           coalesce(array_agg(p.permission) filter (where p.permission is not null), '{}') as permissions
    from company_role cr left join company_role_permission p on p.company_role_id = cr.id
    where ${where as any}
    group by cr.id
    order by cr.is_system desc, cr.id asc`;
  return rows.map((r) => ({
    ...(r as unknown as CompanyRole),
    permissions: orderPermissions(r.permissions)
  }));
}

/** findByOrgIdOrderBySystemDescIdAsc */
export async function listRoles(
  orgId: string,
  db: Db = sql
): Promise<CompanyRole[]> {
  return selectRoles(sql`cr.org_id = ${orgId}`, db);
}

/** A role of the company by id, or null. */
export async function findRole(
  orgId: string,
  id: number,
  db: Db = sql
): Promise<CompanyRole | null> {
  const [r] = await selectRoles(
    sql`cr.org_id = ${orgId} and cr.id = ${id}`,
    db
  );
  return r ?? null;
}

/** findFirstByOrgIdAndBaseRoleAndSystemTrue */
export async function systemRole(
  orgId: string,
  base: Role,
  db: Db = sql
): Promise<CompanyRole | null> {
  const [r] = await selectRoles(
    sql`cr.org_id = ${orgId} and cr.base_role = ${base} and cr.is_system`,
    db
  );
  return r ?? null;
}

// ------------------------------------------------------------------ defaults

const hasRoles = new Set<string>();

async function insertRole(
  db: Db,
  orgId: string,
  name: string,
  description: string | null,
  base: Role,
  perms: string[],
  system: boolean,
  dataScope: DataScope | null
): Promise<number | null> {
  const now = nowLocal();
  const [r] = await db`
    insert into company_role (org_id, name, description, base_role, is_system, data_scope, created_at, updated_at)
    values (${orgId}, ${name}, ${description}, ${base}, ${system}, ${dataScope}, ${now}, ${now})
    on conflict (org_id, name) do nothing
    returning id`;
  if (!r) return null;
  await savePermissions(
    db,
    r.id,
    PERMISSION_KEYS.filter((k) => perms.includes(k))
  );
  return r.id;
}

async function savePermissions(db: Db, roleId: number, perms: string[]) {
  await db`delete from company_role_permission where company_role_id = ${roleId}`;
  if (perms.length) {
    await db`insert into company_role_permission ${db(
      perms.map((permission) => ({ companyRoleId: roleId, permission })),
      'companyRoleId',
      'permission'
    )}`;
  }
}

/** Creates the four built-in roles (Employee, Manager, HR Admin, CEO) for a company that has none. */
export async function ensureDefaultRoles(
  orgId: string,
  db: Db = sql
): Promise<void> {
  if (!orgId || hasRoles.has(orgId)) return;
  const [any] =
    await db`select 1 from company_role where org_id = ${orgId} limit 1`;
  if (!any) {
    await insertRole(
      db,
      orgId,
      'Employee',
      'Regular employee: own attendance, leave and overtime.',
      'USER',
      [],
      true,
      null
    );
    await insertRole(
      db,
      orgId,
      'Manager',
      'Approves the leave and overtime of their team.',
      'MANAGER_ADMIN',
      MANAGER_DEFAULT,
      true,
      null
    );
    await insertRole(
      db,
      orgId,
      'HR Admin',
      "Full access to the company's HR.",
      'HR_ADMIN',
      PERMISSION_KEYS,
      true,
      null
    );
    await insertRole(
      db,
      orgId,
      'CEO',
      'Company leadership.',
      'CEO',
      MANAGER_DEFAULT,
      true,
      null
    );
  }
  // Only remember it outside a caller's transaction (a rollback would undo the inserts).
  if (db === sql) hasRoles.add(orgId);
}

/** Adds the enterprise roles (Group Admin ... Team Leader) the company does not have yet; returns how many. */
export async function ensureOrganizationRoles(
  orgId: string,
  db: Db = sql
): Promise<number> {
  await ensureDefaultRoles(orgId, db);
  const all = PERMISSION_KEYS;
  const hr = all.filter((k) => k !== 'roles.manage');
  const specs: [string, string, Role, string[], DataScope][] = [
    [
      'Group Admin',
      'Runs the whole group and all its companies.',
      'HR_ADMIN',
      all,
      'COMPANY'
    ],
    ['Company Admin', 'Administers this company.', 'HR_ADMIN', all, 'COMPANY'],
    [
      'Branch Admin',
      'Administers one branch and everything under it.',
      'MANAGER_ADMIN',
      [
        'leave.manage',
        'overtime.manage',
        'attendance.manage',
        'employees.manage',
        'departments.manage'
      ],
      'UNIT_TREE'
    ],
    [
      'HR Manager',
      'Runs HR: employees, leave, organization, jobs.',
      'MANAGER_ADMIN',
      hr,
      'COMPANY'
    ],
    [
      'Department Manager',
      'Heads a department and approves its requests.',
      'MANAGER_ADMIN',
      MANAGER_DEFAULT,
      'UNIT_TREE'
    ],
    [
      'Team Leader',
      'Leads a team and approves its requests.',
      'MANAGER_ADMIN',
      MANAGER_DEFAULT,
      'OWN_UNIT'
    ]
  ];
  let n = 0;
  for (const [name, desc, base, perms, scope] of specs) {
    const [exists] =
      await db`select 1 from company_role where org_id = ${orgId} and lower(name) = lower(${name}) limit 1`;
    if (exists) continue;
    if (
      (await insertRole(db, orgId, name, desc, base, perms, false, scope)) !=
      null
    )
      n++;
  }
  return n;
}

/** ensureDefaultRolesForAllCompanies: returns how many companies got their built-in roles. */
export async function ensureDefaultRolesForAllCompanies(): Promise<number> {
  const orgs = await sql`
    select o.id from organization o
    where not exists (select 1 from company_role cr where cr.org_id = o.id) order by o.id`;
  for (const o of orgs) await ensureDefaultRoles(o.id);
  return orgs.length;
}

// ------------------------------------------------------------------ resolution

/**
 * Role shown for a user: their company role, or the built-in role of their access level.
 * Unlike Java, a company_role_id pointing at another company's role is ignored (falls back).
 */
export async function roleOf(
  user: RoleSubject,
  db: Db = sql
): Promise<CompanyRole | null> {
  if (!user.organizationId) return null;
  if (user.companyRoleId != null) {
    const r = await findRole(user.organizationId, user.companyRoleId, db);
    if (r) return r;
  }
  await ensureDefaultRoles(user.organizationId, db);
  return systemRole(user.organizationId, baseOf(user), db);
}

/** roleOf for many users of one company with one query: `const of = await resolver(orgId); of(user)`. */
export async function resolver(
  orgId: string,
  db: Db = sql
): Promise<(user: RoleSubject) => CompanyRole | null> {
  await ensureDefaultRoles(orgId, db);
  const all = await listRoles(orgId, db);
  const byId = new Map<number, CompanyRole>();
  const systemByBase = new Map<Role, CompanyRole>();
  for (const r of all) {
    byId.set(r.id, r);
    if (r.system) {
      const first = systemByBase.get(r.baseRole);
      if (!first || r.id < first.id) systemByBase.set(r.baseRole, r);
    }
  }
  return (user) => {
    if (!user.organizationId || user.organizationId !== orgId) return null;
    if (user.companyRoleId != null) {
      const r = byId.get(user.companyRoleId);
      if (r) return r;
    }
    return systemByBase.get(baseOf(user)) ?? null;
  };
}

/**
 * Permissions of a user's company role, for the request filter (no signed-in user needed).
 * Null when the employee or their role does not exist.
 */
export async function permissionsOf(
  loginId: string | null,
  orgId: string | null
): Promise<Set<string> | null> {
  if (!loginId || !orgId) return null;
  const [u] = await sql`
    select u.id, u.organization_id, u.company_role_id,
           coalesce((select array_agg(r.role) from user_roles r where r.user_id = u.id and r.role is not null), '{}') as roles
    from users u where u.login_id = ${loginId} and u.organization_id = ${orgId}`;
  if (!u) return null;
  const r = await roleOf(u as unknown as RoleSubject);
  return r ? new Set(r.permissions) : null;
}

// ------------------------------------------------------------------ permission checks

async function signedIn(p: Principal): Promise<UserRow> {
  const me = await loadCurrentUser(p);
  if (!me.organizationId) throw unauthorized('Sign in first.');
  return me;
}

/** The signed-in user when HR admin or their role has this permission; otherwise 403. */
export async function requirePermission(
  p: Principal,
  permission: string
): Promise<UserRow> {
  const me = await signedIn(p);
  if (hasRole(me, 'HR_ADMIN')) return me;
  const r = await roleOf(me);
  if (!r || !r.permissions.includes(permission))
    throw forbidden('You do not have permission to do this.');
  return me;
}

/** Whether the signed-in user is HR admin or has the permission (never throws a 403). */
export async function has(p: Principal, permission: string): Promise<boolean> {
  try {
    await requirePermission(p, permission);
    return true;
  } catch (e) {
    if (e instanceof ApiError) return false;
    throw e;
  }
}

/** Like requirePermission, any one of the permissions is enough. */
export async function requireAnyPermission(
  p: Principal,
  ...permissions: string[]
): Promise<UserRow> {
  const me = await signedIn(p);
  if (hasRole(me, 'HR_ADMIN')) return me;
  const r = await roleOf(me);
  if (!r || !permissions.some((x) => r.permissions.includes(x))) {
    throw forbidden('You do not have permission to do this.');
  }
  return me;
}

/** Whether HR admin or any of the permissions (no error). */
export async function hasAny(
  p: Principal,
  ...permissions: string[]
): Promise<boolean> {
  try {
    await requireAnyPermission(p, ...permissions);
    return true;
  } catch (e) {
    if (e instanceof ApiError) return false;
    throw e;
  }
}

/** The signed-in user themselves (by user id or login id, case-insensitive), or anyone with one of the permissions. */
export async function requireSelfOrAnyPermission(
  p: Principal,
  userId: number | null | undefined,
  loginId: string | null | undefined,
  ...permissions: string[]
): Promise<UserRow> {
  const me = await signedIn(p);
  if (
    (userId != null && userId === me.id) ||
    (loginId != null && loginId.toLowerCase() === me.loginId.toLowerCase())
  ) {
    return me;
  }
  return requireAnyPermission(p, ...permissions);
}

/**
 * Changing base roles needs roles.manage, and only an HR admin may give or take away HR_ADMIN.
 */
export async function requireCanSetBaseRoles(
  p: Principal,
  loginIds: string[] | null | undefined,
  roles: Role[] | null | undefined
): Promise<UserRow> {
  const me = await requireAnyPermission(p, 'roles.manage');
  if (hasRole(me, 'HR_ADMIN')) return me;
  let touchesHr = !!roles && roles.includes('HR_ADMIN');
  if (!touchesHr && loginIds && loginIds.length) {
    touchesHr = (await findUsersByLoginIds(me.organizationId!, loginIds)).some(
      (u) => hasRole(u, 'HR_ADMIN')
    );
  }
  if (touchesHr)
    throw forbidden('Only HR admins can give or remove the HR admin role.');
  return me;
}

/** HR admins, or roles with roles.manage (403 "You do not have permission to manage roles."). */
async function requireRoleManager(p: Principal): Promise<UserRow> {
  const me = await signedIn(p);
  if (hasRole(me, 'HR_ADMIN')) return me;
  const r = await roleOf(me);
  if (!r || !r.permissions.includes('roles.manage')) {
    throw forbidden('You do not have permission to manage roles.');
  }
  return me;
}

// ------------------------------------------------------------------ read

/** [{key, label}] in menu order. */
export function permissionCatalog(): { key: string; label: string }[] {
  return PERMISSIONS.map(([key, label]) => ({ key, label }));
}

/** The JSON a role is shown as (RoleService.view). */
export function roleView(r: CompanyRole, members: number) {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    baseRole: r.baseRole,
    permissions: known(r.permissions),
    system: r.system,
    dataScope: r.dataScope,
    effectiveScope: effectiveScope(r),
    members
  };
}

/** The company's roles with how many employees have each. */
export async function list(p: Principal) {
  const orgId = p.orgId;
  await ensureDefaultRoles(orgId);
  const of = await resolver(orgId);
  const counts = new Map<number, number>();
  for (const u of await listCompanyUsers(orgId)) {
    const r = of(u);
    if (r) counts.set(r.id, (counts.get(r.id) ?? 0) + 1);
  }
  return (await listRoles(orgId)).map((r) =>
    roleView(r, counts.get(r.id) ?? 0)
  );
}

/** Permissions of the signed-in user (drives which menus they see). */
export async function myAccess(p: Principal) {
  const me = await loadCurrentUser(p);
  if (!me.organizationId) return { permissions: [] as string[] };
  await ensureDefaultRoles(me.organizationId);
  const role = await roleOf(me);
  const hr = hasRole(me, 'HR_ADMIN');
  return {
    roleId: role?.id ?? null,
    roleName: role?.name ?? null,
    baseRole: role?.baseRole ?? null,
    permissions: hr
      ? [...PERMISSION_KEYS]
      : role
      ? known(role.permissions)
      : [],
    dataScope: role ? effectiveScope(role) : 'SELF',
    platformAdmin: p.platformAdmin
  };
}

// ------------------------------------------------------------------ write

type Draft = Omit<CompanyRole, 'id' | 'createdAt' | 'updatedAt'> & {
  id?: number;
};

/** Permissions of a role being saved: legacy keys dropped, any other unknown key refused (400). */
export function permissionsToSave(requested: unknown[]): string[] {
  const out: string[] = [];
  for (const o of requested) {
    const k = String(o);
    if (LEGACY_PERMISSIONS.has(k)) continue;
    if (!KNOWN.has(k)) throw badRequest('Unknown permission: ' + k);
    if (!out.includes(k)) out.push(k);
  }
  return out;
}

async function apply(
  role: Draft,
  body: Record<string, unknown>,
  creating: boolean,
  db: Db
): Promise<void> {
  const rawName = body.name;
  if (creating || rawName != null) {
    const name = rawName == null ? '' : String(rawName).trim();
    if (name === '') throw badRequest('Role name is required.');
    if (name.length > 60) throw badRequest('Role name is too long.');
    if (name.toLowerCase() !== (role.name ?? '').toLowerCase()) {
      const [dup] =
        await db`select 1 from company_role where org_id = ${role.orgId} and lower(name) = lower(${name}) limit 1`;
      if (dup) throw conflict(`A role named "${name}" already exists.`);
    }
    if (role.system && name !== role.name)
      throw badRequest('Built-in roles cannot be renamed.');
    role.name = name;
  }
  if ('description' in body) {
    const d = body.description;
    const desc = d == null ? null : String(d).trim();
    role.description =
      desc == null || desc === ''
        ? null
        : desc.substring(0, Math.min(300, desc.length));
  }
  const rawBase = body.baseRole;
  if (creating || rawBase != null) {
    if (
      role.system &&
      rawBase != null &&
      String(rawBase).toUpperCase() !== String(role.baseRole).toUpperCase()
    ) {
      throw badRequest(
        'The access level of a built-in role cannot be changed.'
      );
    }
    const b = rawBase == null ? 'USER' : String(rawBase).trim().toUpperCase();
    if (!BASE_ROLES.includes(b as Role)) {
      throw badRequest(
        'Access level must be USER, MANAGER_ADMIN, HR_ADMIN or CEO.'
      );
    }
    role.baseRole = b as Role;
  }
  if ('dataScope' in body) {
    const sc = body.dataScope;
    if (sc == null || String(sc).trim() === '') {
      role.dataScope = null;
    } else {
      const v = String(sc).trim().toUpperCase();
      if (!DATA_SCOPES.includes(v as DataScope))
        throw badRequest('Scope must be COMPANY, UNIT_TREE, OWN_UNIT or SELF.');
      role.dataScope = v as DataScope;
    }
    if (role.baseRole === 'HR_ADMIN' && role.system) role.dataScope = 'COMPANY';
  }
  if (Array.isArray(body.permissions)) {
    role.permissions = permissionsToSave(body.permissions);
  } else if (creating) {
    role.permissions = [];
  }
}

async function saveRole(db: Db, role: Draft): Promise<number> {
  const now = nowLocal();
  let id = role.id;
  if (id == null) {
    const [r] = await db`
      insert into company_role (org_id, name, description, base_role, is_system, data_scope, created_at, updated_at)
      values (${role.orgId}, ${role.name}, ${role.description}, ${role.baseRole}, ${role.system}, ${role.dataScope}, ${now}, ${now})
      returning id`;
    id = r.id as number;
  } else {
    await db`
      update company_role set name = ${role.name}, description = ${role.description}, base_role = ${role.baseRole},
        data_scope = ${role.dataScope}, updated_at = ${now}
      where id = ${id} and org_id = ${role.orgId}`;
  }
  await savePermissions(db, id, role.permissions);
  return id;
}

async function usersWithRole(role: CompanyRole, db: Db): Promise<UserRow[]> {
  const of = await resolver(role.orgId, db);
  return (await listCompanyUsers(role.orgId, db)).filter(
    (u) => of(u)?.id === role.id
  );
}

/** Body: name, description, baseRole, dataScope, permissions[]. */
export async function create(p: Principal, body: Record<string, unknown>) {
  const me = await requireRoleManager(p);
  const orgId = me.organizationId!;
  await ensureDefaultRoles(orgId);
  return sql.begin(async (tx) => {
    const draft: Draft = {
      orgId,
      name: '',
      description: null,
      baseRole: 'USER',
      permissions: [],
      system: false,
      dataScope: null
    };
    draft.name = undefined as unknown as string; // "creating": no current name
    await apply(draft, body ?? {}, true, tx);
    const id = await saveRole(tx, draft);
    return roleView((await findRole(orgId, id, tx))!, 0);
  });
}

async function findInMyCompany(
  p: Principal,
  id: number,
  db: Db
): Promise<CompanyRole> {
  const r = await findRole(p.orgId, id, db);
  if (!r) throw notFound('Role not found.');
  return r;
}

export async function update(
  p: Principal,
  id: number,
  body: Record<string, unknown>
) {
  await requireRoleManager(p);
  return sql.begin(async (tx) => {
    const role = await findInMyCompany(p, id, tx);
    if (role.system && role.baseRole === 'HR_ADMIN') {
      throw badRequest(
        'The built-in HR Admin role always has every permission and cannot be changed.'
      );
    }
    const before = role.baseRole;
    const members = await usersWithRole(role, tx);
    const draft: Draft = { ...role };
    await apply(draft, body ?? {}, false, tx);
    await saveRole(tx, draft);
    if (before !== draft.baseRole) {
      for (const u of members) await setUserRoles(u.id, [draft.baseRole], tx);
    }
    const saved = (await findRole(p.orgId, id, tx))!;
    return roleView(saved, (await usersWithRole(saved, tx)).length);
  });
}

/** RoleService.delete (renamed: `delete` is a reserved word). */
export async function deleteRole(p: Principal, id: number): Promise<void> {
  await requireRoleManager(p);
  await sql.begin(async (tx) => {
    const role = await findInMyCompany(p, id, tx);
    if (role.system) throw badRequest('Built-in roles cannot be deleted.');
    const members = (await usersWithRole(role, tx)).length;
    if (members > 0) {
      throw badRequest(
        `Give the ${members} employee(s) with "${role.name}" another role first.`
      );
    }
    await tx`delete from company_role_permission where company_role_id = ${role.id}`;
    await tx`delete from company_role where id = ${role.id} and org_id = ${p.orgId}`;
  });
}

/**
 * Assigns a company role to an employee AND saves it: users.company_role_id and users.roles = {base}.
 * (Java changed the entity and the caller saved it.) 400 "Unknown role." for a role of another company;
 * 400 when this would remove the company's last active HR admin.
 */
export async function assign(
  user: RoleSubject,
  roleId: number,
  db: Db = sql
): Promise<CompanyRole> {
  const role = user.organizationId
    ? await findRole(user.organizationId, roleId, db)
    : null;
  if (!role) throw badRequest('Unknown role.');
  if (
    hasRole(user as any, 'HR_ADMIN') &&
    role.baseRole !== 'HR_ADMIN' &&
    user.id != null
  ) {
    const [other] = await db`
      select 1 from users u
      where u.organization_id = ${user.organizationId} and u.id <> ${user.id}
        and upper(coalesce(u.active_status, 'Y')) = 'Y'
        and exists (select 1 from user_roles r where r.user_id = u.id and r.role = 'HR_ADMIN') limit 1`;
    if (!other) throw badRequest('The company needs at least one HR admin.');
  }
  if (user.id != null) {
    await db`update users set company_role_id = ${role.id} where id = ${user.id}`;
    await setUserRoles(user.id, [role.baseRole], db);
  }
  return role;
}

// ------------------------------------------------------------------ company admins (HR admins)

async function requireHrAdmin(p: Principal): Promise<UserRow> {
  const me = await signedIn(p);
  if (!hasRole(me, 'HR_ADMIN'))
    throw forbidden('Only HR admins can manage admins.');
  return me;
}

function person(u: UserRow, meId: number) {
  return {
    loginId: u.loginId,
    name: u.fullName != null ? u.fullName : u.name,
    email: u.email,
    position: u.position,
    department: u.department ? u.department.name : null,
    profilePhoto: u.profilePhoto,
    you: u.id === meId
  };
}

async function adminsOf(me: UserRow, db: Db = sql) {
  const key = (u: UserRow) => String(u.fullName != null ? u.fullName : u.name);
  return (await listCompanyUsers(me.organizationId!, db))
    .filter((u) => isActiveUser(u) && hasRole(u, 'HR_ADMIN'))
    .sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))
    .map((u) => person(u, me.id));
}

/** The company's active HR admins. */
export async function admins(p: Principal) {
  return adminsOf(await requireHrAdmin(p));
}

/** Makes an active employee an HR admin (the built-in HR Admin role). */
export async function addAdmin(p: Principal, loginId: string) {
  const me = await requireHrAdmin(p);
  const org = me.organizationId!;
  return sql.begin(async (tx) => {
    const u = await findUserByLoginId(org, loginId, tx);
    if (!u) throw notFound('Employee not found.');
    if (!isActiveUser(u)) throw badRequest('This employee is not active.');
    if (hasRole(u, 'HR_ADMIN')) throw conflict('Already an admin.');
    await ensureDefaultRoles(org, tx);
    const hr = await systemRole(org, 'HR_ADMIN', tx);
    if (!hr) throw new ApiError(500, 'The HR admin role is missing.');
    await assign(u, hr.id, tx);
    await tx`update users set updated_by = ${
      me.id
    }, update_at = ${todayLocal()} where id = ${u.id}`;
    return adminsOf(me, tx);
  });
}

/** Takes admin rights away (back to the built-in Employee role); the company keeps at least one HR admin. */
export async function removeAdmin(p: Principal, loginId: string) {
  const me = await requireHrAdmin(p);
  const org = me.organizationId!;
  return sql.begin(async (tx) => {
    const u = await findUserByLoginId(org, loginId, tx);
    if (!u) throw notFound('Employee not found.');
    if (!hasRole(u, 'HR_ADMIN'))
      throw conflict('This employee is not an admin.');
    await ensureDefaultRoles(org, tx);
    const employee = await systemRole(org, 'USER', tx);
    if (!employee) throw new ApiError(500, 'The employee role is missing.');
    await assign(u, employee.id, tx);
    await tx`update users set updated_by = ${
      me.id
    }, update_at = ${todayLocal()} where id = ${u.id}`;
    return adminsOf(me, tx);
  });
}
