import 'server-only';
import { sql, type Db } from '../db';
import type { Role } from '../access-policy';
import type { OrgUnitType } from './org-tree-rules';

/**
 * The employee row (JPA entity employee/model/User with the relations callers read), loaded with one
 * query, plus the Jackson JSON shapes of User, Department, HourSet, Organization.
 *
 * Every loader here takes the company explicitly; the "own company" checks live in current-company.ts.
 */

export type { Role };
export const ROLE_ORDER: Role[] = ['MANAGER_ADMIN', 'HR_ADMIN', 'USER', 'CEO'];
export type MultiDevice = 'ON' | 'OFF';

/** Department entity JSON (org/model/Department as Jackson wrote it, incl. its computed getters). */
export interface DepartmentJson {
  id: number;
  name: string;
  /** @JsonIncludeProperties({"id","name","code"}) */
  organization: { id: string; name: string | null; code: string | null } | null;
  departmentCode: string | null;
  parentDepartmentCode: string | null;
  unitType: OrgUnitType | null;
  headUserId: number | null;
  sortOrder: number | null;
  active: boolean | null;
  description: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  /** getUnitTypeOrDefault() */
  unitTypeOrDefault: OrgUnitType;
  /** isActiveUnit() */
  activeUnit: boolean;
  /** getParentId() */
  parentId: number | null;
}

/** WorkHourSet JSON as nested in HourSet (hourSets ignored). */
export interface WorkHourSetJson {
  id: number;
  workType: 'FULL_TIME' | 'PART_TIME' | 'FLEXIBLE';
  name: string | null;
  orgId: string | null;
}

/** HourSet entity JSON (table seting_hours). */
export interface HourSetJson {
  id: number;
  startWorkTime: string;
  endWorkTime: string;
  flexMinutes: number | null;
  orgId: string | null;
  workHourSet: WorkHourSetJson | null;
}

export interface ContractJson {
  id: number;
  name: string;
  startDate: string | null;
  endDate: string | null;
  orgId: string | null;
}

/** A users row with its relations. Column names are camelCase; never contains secrets. */
export interface UserRow {
  id: number;
  name: string | null;
  fullName: string | null;
  hiredDate: string | null;
  departmentId: number | null;
  email: string | null;
  phone: string | null;
  position: string | null;
  profilePhoto: string | null;
  loginId: string;
  /** organization.id; the company the user belongs to */
  organizationId: string | null;
  /** user_roles, sorted alphabetically */
  roles: Role[];
  defaultWorkHourSetId: number | null;
  internalId: string | null;
  jobType: string | null;
  topikLevel: string | null;
  edu: string | null;
  khmerName: string | null;
  koreanName: string | null;
  gender: string | null;
  dateOfBirth: string | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  contractId: number | null;
  remark: string | null;
  availableChecking: string | null;
  multiDevices: MultiDevice | null;
  /** users.updated_by (id of the employee who last changed the row) */
  updatedBy: number | null;
  /** users.update_at (LocalDate) */
  updatedAt: string | null;
  activeStatus: string;
  companyRoleId: number | null;
  department: DepartmentJson | null;
  defaultWorkHour: HourSetJson | null;
  contract: ContractJson | null;
  /** full name of updatedBy (what UserDto.updatedBy shows) */
  updatedByName: string | null;
}

/** JSON fragment of a department row aliased `d` with its organization aliased `dorg`. */
export const departmentJsonSql = (db: Db = sql) => db`
  case when d.id is null then null else json_build_object(
    'id', d.id, 'name', d.name,
    'organization', case when dorg.id is null then null else json_build_object('id', dorg.id, 'name', dorg.name, 'code', dorg.code) end,
    'departmentCode', d.department_code, 'parentDepartmentCode', d.parent_department_code,
    'unitType', d.unit_type, 'headUserId', d.head_user_id, 'sortOrder', d.sort_order, 'active', d.active,
    'description', d.description, 'createdAt', d.created_at, 'updatedAt', d.updated_at,
    'unitTypeOrDefault', coalesce(d.unit_type, 'DEPARTMENT'), 'activeUnit', coalesce(d.active, true),
    'parentId', d.parent_id) end`;

/** JSON fragment of an hour set aliased `h` with its schedule aliased `w`. */
export const hourSetJsonSql = (db: Db = sql) => db`
  case when h.id is null then null else json_build_object(
    'id', h.id, 'startWorkTime', h.start_work_time, 'endWorkTime', h.end_work_time,
    'flexMinutes', h.flex_minutes, 'orgId', h.org_id,
    'workHourSet', case when w.id is null then null else json_build_object('id', w.id, 'workType', w.work_type, 'name', w.name, 'orgId', w.org_id) end
  ) end`;

/**
 * Users with their relations. `where` is a sql fragment over alias `u` (users), e.g.
 * selectUsers(db`u.organization_id = ${orgId} and u.id = ${id}`). Add your own ordering with `orderBy`.
 */
export async function selectUsers(
  where: unknown,
  orderBy?: unknown,
  db: Db = sql
): Promise<UserRow[]> {
  const rows = await db`
    select u.id, u.name, u.full_name, u.hired_date, u.department_id, u.email, u.phone, u.position,
           u.profile_photo, u.login_id, u.organization_id, u.default_work_hour_set_id, u.internal_id,
           u.job_type, u.topik_level, u.edu, u.khmer_name, u.korean_name, u.gender, u.date_of_birth,
           u.address, u.emergency_contact_name, u.emergency_contact_phone, u.contract_id, u.remark,
           u.available_checking, u.multi_devices, u.updated_by, u.update_at as updated_at,
           u.active_status, u.company_role_id,
           coalesce((select array_agg(r.role order by r.role) from user_roles r
                     where r.user_id = u.id and r.role is not null), '{}') as roles,
           ub.full_name as updated_by_name,
           ${departmentJsonSql(db)} as department,
           ${hourSetJsonSql(db)} as default_work_hour,
           case when c.id is null then null else json_build_object('id', c.id, 'name', c.name,
             'startDate', c.start_date, 'endDate', c.end_date, 'orgId', c.org_id) end as contract
    from users u
    left join department d on d.id = u.department_id
    left join organization dorg on dorg.id = d.organization_id
    left join seting_hours h on h.id = u.default_work_hour_set_id
    left join work_hour_set w on w.id = h.work_hour_set_id
    left join users ub on ub.id = u.updated_by
    left join contract c on c.id = u.contract_id
    where ${where as any}
    ${orderBy ? db`order by ${orderBy as any}` : db``}`;
  return rows as unknown as UserRow[];
}

export const isActiveUser = (u: Pick<UserRow, 'activeStatus'>) =>
  (u.activeStatus == null ? 'Y' : u.activeStatus).toUpperCase() === 'Y';

export const hasRole = (
  u: { roles: Role[] | Set<Role> | null | undefined },
  r: Role
) =>
  !!u.roles && (u.roles instanceof Set ? u.roles.has(r) : u.roles.includes(r));

/** Display name used across services: full name, else login id. */
export const displayName = (u: Pick<UserRow, 'fullName' | 'loginId'>) =>
  u.fullName == null || u.fullName.trim() === '' ? u.loginId : u.fullName;

export interface AttExceptionJson {
  id: number;
  startDate: string | null;
  endDate: string | null;
  reason: string | null;
}

/** att_except rows of users (the User entity serialized them as `attExceptions`). */
export async function loadAttExceptions(
  userIds: number[],
  db: Db = sql
): Promise<Map<number, AttExceptionJson[]>> {
  const out = new Map<number, AttExceptionJson[]>();
  if (userIds.length === 0) return out;
  const rows = await db`
    select id, user_id, start_date, end_date, reason from att_except where user_id in ${db(
      userIds
    )} order by id`;
  for (const r of rows) {
    const list = out.get(r.userId) ?? [];
    list.push({
      id: r.id,
      startDate: r.startDate,
      endDate: r.endDate,
      reason: r.reason
    });
    out.set(r.userId, list);
  }
  return out;
}

/**
 * The User entity as Jackson wrote it when a service returned it directly (field order kept;
 * organization, updatedBy, codeExpiration, notifications and manageUsers are @JsonIgnore'd).
 * `attExceptions` was a lazily loaded list that got serialized too: pass it from loadAttExceptions
 * when the endpoint returned it, otherwise [] is written.
 */
export function userEntityJson(
  u: UserRow,
  attExceptions: AttExceptionJson[] = []
) {
  return {
    id: u.id,
    name: u.name,
    fullName: u.fullName,
    hiredDate: u.hiredDate,
    department: u.department,
    email: u.email,
    phone: u.phone,
    position: u.position,
    profilePhoto: u.profilePhoto,
    loginId: u.loginId,
    roles: sortRoles(u.roles),
    default_work_hour: u.defaultWorkHour,
    internalId: u.internalId,
    jobType: u.jobType,
    topikLevel: u.topikLevel,
    edu: u.edu,
    khmerName: u.khmerName,
    koreanName: u.koreanName,
    gender: u.gender,
    dateOfBirth: u.dateOfBirth,
    address: u.address,
    emergencyContactName: u.emergencyContactName,
    emergencyContactPhone: u.emergencyContactPhone,
    contract: u.contract,
    remark: u.remark,
    attExceptions,
    availableChecking: u.availableChecking,
    multiDevices: u.multiDevices,
    updatedAt: u.updatedAt,
    activeStatus: u.activeStatus,
    companyRoleId: u.companyRoleId
  };
}

/** Roles in enum order (MANAGER_ADMIN, HR_ADMIN, USER, CEO); Java's HashSet order was arbitrary. */
export function sortRoles(roles: Iterable<Role> | null | undefined): Role[] {
  const set = new Set(roles ?? []);
  return ROLE_ORDER.filter((r) => set.has(r));
}

// ------------------------------------------------------------------ organization

export interface OrganizationRow {
  id: string;
  name: string | null;
  lat: number | null;
  lng: number | null;
  range: number | null;
  checkInMethods: string | null;
  machineSyncMode: string | null;
  machineSyncTimes: string | null;
  machineSyncDays: string | null;
  code: string | null;
  status: string | null;
  createdAt: string | null;
  approvedAt: string | null;
  brandColor: string | null;
  googleDomains: string | null;
  defaultHourSetId: number | null;
  plan: string | null;
  employeeLimit: number | null;
  trialEndsAt: string | null;
  closedAt: string | null;
  dataDeletedAt: string | null;
}

/** The organization row without the @JsonIgnore'd columns (contacts, logo, icon, seal, tax id, HR contact). */
export async function loadOrganization(
  orgId: string,
  db: Db = sql
): Promise<OrganizationRow | null> {
  const [o] = await db`
    select id, name, lat, lng, range, check_in_methods, machine_sync_mode, machine_sync_times,
           machine_sync_days, code, status, created_at, approved_at, brand_color, google_domains,
           default_hour_set_id, plan, employee_limit, trial_ends_at, closed_at, data_deleted_at
    from organization where id = ${orgId}`;
  return (o as unknown as OrganizationRow) ?? null;
}

/** Organization entity JSON (same field order; Organization.isActive() is @JsonIgnore'd). */
export function organizationJson(o: OrganizationRow) {
  return {
    id: o.id,
    name: o.name,
    lat: o.lat,
    lng: o.lng,
    range: o.range,
    checkInMethods: o.checkInMethods,
    machineSyncMode: o.machineSyncMode,
    machineSyncTimes: o.machineSyncTimes,
    machineSyncDays: o.machineSyncDays,
    code: o.code,
    status: o.status,
    createdAt: o.createdAt,
    approvedAt: o.approvedAt,
    brandColor: o.brandColor,
    googleDomains: o.googleDomains,
    defaultHourSetId: o.defaultHourSetId,
    plan: o.plan,
    employeeLimit: o.employeeLimit,
    trialEndsAt: o.trialEndsAt,
    closedAt: o.closedAt,
    dataDeletedAt: o.dataDeletedAt
  };
}

/** Department entity JSON for one unit of the company (null when it is not the company's). */
export async function loadDepartmentJson(
  orgId: string,
  unitId: number,
  db: Db = sql
): Promise<DepartmentJson | null> {
  const [r] = await db`
    select ${departmentJsonSql(db)} as j
    from department d left join organization dorg on dorg.id = d.organization_id
    where d.id = ${unitId} and d.organization_id = ${orgId}`;
  return (r?.j as DepartmentJson) ?? null;
}
