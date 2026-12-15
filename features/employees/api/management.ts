// Company sign-up, organization management, employee management, departments and company roles.
import { invalidateShared, sharedRequest } from '@/lib/sharedRequest';
import { viaBootstrap } from '@/lib/api/bootstrap';
import ihttps from '@/lib/api/ihttp';
import { api } from '@/features/auth/api/inteceptor';

const auth = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('tid')}` }
});

/** Reads the backend's error message from an axios error. */
/** The server's own explanation when it gives one (message, Spring's "detail", or a field error), else the fallback. */
export const errorMessage = (
  error: any,
  fallback = 'Something went wrong.'
) => {
  if (typeof error === 'string') return error.trim() || fallback;
  // axios errors carry the response; the ihttps client rejects with the response itself
  const res = error?.response ?? (error?.status ? error : undefined);
  const d = res?.data;
  // Older endpoints answer with Spring's default {status, error, path} and no message
  if (!d?.message && res?.status === 403)
    return 'You do not have permission to do this.';
  if (!d?.message && res?.status === 404) return 'Not found.';
  const msg =
    d?.message ||
    d?.detail ||
    d?.error_description ||
    (Array.isArray(d?.errors)
      ? d.errors[0]?.defaultMessage || d.errors[0]?.message
      : null);
  return typeof msg === 'string' && msg.trim() && msg !== 'Bad Request'
    ? msg
    : fallback;
};

// ------------------------------------------------------------- public sign-up

export const sendCompanySignupCode = (eml: string, flnm: string) =>
  api.post('/api/v1/company/send-code', { eml, flnm });

export const registerCompany = (body: Record<string, string>) =>
  api.post('/api/v1/company/register', body);

export const lookupCompanyCode = (code: string) =>
  api.get(`/api/v1/company/code/${encodeURIComponent(code.trim())}`);

export const registerEmployee = (body: Record<string, string>) =>
  api.post('/api/v1/auth/register', body);

/** Sign-up form: is this ID free? -> { available, message? } */
export const checkSignupId = (id: string, companyCode?: string) =>
  api.get('/api/v1/auth/register/check-id', { params: { id, companyCode } });
export const sendSignupEmailCode = (body: {
  companyCode: string;
  eml: string;
  flnm?: string;
}) => api.post('/api/v1/auth/register/send-code', body);
/** -> { emailToken } to send with registerEmployee */
export const verifySignupEmail = (body: {
  companyCode: string;
  eml: string;
  code: string;
}) => api.post('/api/v1/auth/register/verify-email', body);

// ---------------------------------------------------------------- my company

export const getMyCompany = () => ihttps.get('v1/company/me', auth());

/** Settings > Company: my company's details, HR contact, seal and (read-only) plan. */
export type CompanyInfo = {
  id: string;
  code: string;
  name: string;
  taxId?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  hrContactName?: string | null;
  hrContactTitle?: string | null;
  hrContactPhone?: string | null;
  hrContactEmail?: string | null;
  seal?: string | null;
  plan?: string | null;
  employeeLimit?: number | null;
  trialEndsAt?: string | null;
  activeEmployeeCount?: number;
};
export const getCompanyInfo = () => ihttps.get('v1/company/info', auth());
export const saveCompanyInfo = (body: Partial<CompanyInfo>) =>
  ihttps.put('v1/company/info', body, auth());
// The page load's /v1/me/bootstrap carries the same payload (its `access` part).
export const getMyAccess = () =>
  viaBootstrap('access', () =>
    sharedRequest('me/access', () => ihttps.get('v1/me/access', auth()), 10_000)
  );

// ------------------------------------------------- organization management

export type Company = {
  id: string;
  name: string;
  code: string;
  status: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'REJECTED' | 'CLOSED';
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  reason?: string;
  createdAt?: string;
  approvedAt?: string;
  employeeCount: number;
  /** TRIAL, STARTER, STANDARD or ENTERPRISE; empty for older companies (no limit) */
  plan?: Plan | null;
  /** Most active employees allowed; empty = no limit */
  employeeLimit?: number | null;
  trialEndsAt?: string | null;
  closedAt?: string | null;
  /** Closed companies: personal data is deleted after this day */
  deleteAfter?: string | null;
  dataDeletedAt?: string | null;
  adminId?: string;
  adminName?: string;
  adminEmail?: string;
  /** The signed-in platform admin's own company (it cannot be suspended) */
  mine?: boolean;
  /** Every HR admin of the company */
  admins?: {
    userId: string;
    fullName?: string;
    email?: string;
    active: boolean;
  }[];
};

export const listCompanies = (status?: string) =>
  ihttps.get('platform/companies', {
    ...auth(),
    params: status ? { status } : {}
  });
/** One page of companies (page from 0), newest first; q searches name, code and email. */
export const searchCompanies = (params: {
  status?: string;
  q?: string;
  page: number;
  size?: number;
}) =>
  ihttps.get('platform/companies', {
    ...auth(),
    params: {
      page: params.page,
      size: params.size ?? 20,
      ...(params.status ? { status: params.status } : {}),
      ...(params.q?.trim() ? { q: params.q.trim() } : {})
    }
  });

/** A unit of the company's organization; parentId links units into a tree. */
export type CompanyUnit = {
  id: number;
  parentId: number | null;
  code?: string;
  name: string;
  type?: string;
  active: boolean;
  headName?: string | null;
  headcount: number;
};

/** Company detail for platform admins: list fields, activity figures and the org structure. */
export type CompanyDetail = Company & {
  activeEmployeeCount: number;
  activeUsers30d: number;
  lastActivityAt?: string | null;
  units: CompanyUnit[];
};

export const getCompany = (id: string) =>
  ihttps.get(`platform/companies/${encodeURIComponent(id)}`, auth());

export const getCompanyStats = () =>
  ihttps.get('platform/companies/stats', auth());
export const updateCompany = (id: string, body: Partial<Company>) =>
  ihttps.put(`platform/companies/${id}`, body, auth());
export const approveCompany = (id: string) =>
  ihttps.post(`platform/companies/${id}/approve`, {}, auth());
export const rejectCompany = (id: string, reason: string) =>
  ihttps.post(`platform/companies/${id}/reject`, { reason }, auth());
export const suspendCompany = (id: string, reason: string) =>
  ihttps.post(`platform/companies/${id}/suspend`, { reason }, auth());
export const reactivateCompany = (id: string) =>
  ihttps.post(`platform/companies/${id}/reactivate`, {}, auth());

export const PLANS = ['TRIAL', 'STARTER', 'STANDARD', 'ENTERPRISE'] as const;
export type Plan = (typeof PLANS)[number];
/** Platform admin sets the plan, employee limit (null = none) and, for a trial, its last day. */
export const updateCompanyPlan = (
  id: string,
  body: {
    plan: Plan;
    employeeLimit: number | null;
    trialEndsAt?: string | null;
    reason?: string;
  }
) => ihttps.put(`platform/companies/${id}/plan`, body, auth());
/** Nobody can sign in any more; data is kept for the retention period, then personal data is deleted. */
export const closeCompany = (id: string, reason: string) =>
  ihttps.post(`platform/companies/${id}/close`, { reason }, auth());
export const reopenCompany = (id: string) =>
  ihttps.post(`platform/companies/${id}/reopen`, {}, auth());
/** Downloads a copy of the company's data (ZIP of CSV files). */
export const exportCompany = async (id: string) => {
  try {
    const r = await ihttps.get(`platform/companies/${id}/export`, {
      ...auth(),
      responseType: 'blob'
    });
    const name =
      /filename="([^"]+)"/.exec(
        String(r.headers?.['content-disposition'] || '')
      )?.[1] || `company-${id}.zip`;
    const url = URL.createObjectURL(r.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e: any) {
    // the error body is a Blob too: read the JSON message out of it
    const res = e?.response ?? e;
    if (res?.data instanceof Blob) {
      try {
        res.data = JSON.parse(await res.data.text());
      } catch {
        /* keep the generic message */
      }
    }
    throw e;
  }
};

/** Emails a temporary password to a user of any company (e.g. a locked-out HR admin). Only the user sees it. */
export const resetCompanyUserPassword = (
  orgId: string,
  userId: string,
  reason: string
) =>
  ihttps.post(
    `platform/companies/${orgId}/users/${encodeURIComponent(
      userId
    )}/reset-password`,
    { reason },
    auth()
  );

/** One thing a platform admin did to a company. */
export type PlatformActivity = {
  id: number;
  orgId: string;
  companyName?: string;
  action:
    | 'APPROVE'
    | 'REJECT'
    | 'SUSPEND'
    | 'REACTIVATE'
    | 'EDIT'
    | 'RESET_PASSWORD'
    | 'ADMIN_GRANT'
    | 'ADMIN_REVOKE';
  actorUserId?: string;
  actorName?: string;
  targetUserId?: string;
  reason?: string;
  detail?: string;
  createdAt: string;
};

/** What platform admins did, newest first; for one company when orgId is given. */
export const listPlatformActivity = (orgId?: string, limit = 100) =>
  ihttps.get('platform/activity', {
    ...auth(),
    params: orgId ? { orgId, limit } : { limit }
  });

// ------------------------------------------------------------ platform admins

export type PlatformAdmin = {
  userId: string;
  orgId: string;
  companyName?: string;
  fullName?: string;
  email?: string;
  lastLoginAt?: string;
  me: boolean;
};

export const listPlatformAdmins = () => ihttps.get('platform/admins', auth());
/** Who a login ID belongs to, to check before making them a platform admin. */
export const lookupPlatformAdmin = (orgId: string, userId: string) =>
  ihttps.get('platform/admins/lookup', {
    ...auth(),
    params: { orgId, userId }
  });
export const addPlatformAdmin = (orgId: string, userId: string) =>
  ihttps.post('platform/admins', { orgId, userId }, auth());
export const removePlatformAdmin = (orgId: string, userId: string) =>
  ihttps.delete(
    `platform/admins/${orgId}/${encodeURIComponent(userId)}`,
    auth()
  );

// ------------------------------------------------------------ first-run setup

// /setup forwards to /signin, which asks again: share one answer for a few seconds.
export const getSetupStatus = () =>
  sharedRequest('setupStatus', () => api.get('/api/v1/setup/status'), 5_000);
export const completeSetup = (body: Record<string, string>) =>
  api
    .post('/api/v1/setup', body)
    .finally(() => invalidateShared('setupStatus'));

// ------------------------------------------------------- employee management

export type Employee = {
  id: number;
  userId: string;
  fullName: string;
  email?: string;
  phone?: string;
  position?: string;
  employeeNo?: string;
  gender?: string;
  dateOfBirth?: string;
  hiredDate?: string;
  departmentId?: number;
  departmentName?: string;
  roleId?: number;
  roleName?: string;
  baseRole?: string;
  activeStatus: 'Y' | 'N';
  loginStatus: string;
};

export const listEmployees = (params: {
  q?: string;
  status?: string;
  departmentId?: number;
}) => ihttps.get('admin/employees', { ...auth(), params });
export const createEmployee = (body: Record<string, any>) =>
  ihttps.post('admin/employees', body, auth());
export const updateEmployee = (id: number, body: Record<string, any>) =>
  ihttps.put(`admin/employees/${id}`, body, auth());
export const deactivateEmployee = (id: number) =>
  ihttps.post(`admin/employees/${id}/deactivate`, {}, auth());
export const activateEmployee = (id: number) =>
  ihttps.post(`admin/employees/${id}/activate`, {}, auth());
export const createEmployeeLogin = (id: number) =>
  ihttps.post(`admin/employees/${id}/login`, {}, auth());

// --------------------------------------------------------------- departments

export type Department = {
  id: number;
  name: string;
  departmentCode: string;
  parentDepartmentCode?: string;
};

export const listDepartments = () =>
  ihttps.get('admin/department/organization/mine', auth());
export const createDepartment = (body: Partial<Department>) =>
  ihttps.post('admin/department', body, auth());
export const updateDepartment = (id: number, body: Partial<Department>) =>
  ihttps.put(`admin/department/${id}`, body, auth());
export const deleteDepartment = (id: number) =>
  ihttps.delete(`admin/department/${id}`, auth());

// --------------------------------------------------------------------- roles

export type CompanyRole = {
  id: number;
  name: string;
  description?: string;
  baseRole: 'USER' | 'MANAGER_ADMIN' | 'HR_ADMIN' | 'CEO';
  permissions: string[];
  system: boolean;
  members: number;
  /** Chosen reach (null = default of the access level) and the reach that applies. */
  dataScope?: DataScope | null;
  effectiveScope?: DataScope;
};

export type DataScope = 'COMPANY' | 'UNIT_TREE' | 'OWN_UNIT' | 'SELF';

export const DATA_SCOPES: { key: DataScope; label: string; help: string }[] = [
  {
    key: 'COMPANY',
    label: 'Whole company',
    help: 'Sees everyone in the company.'
  },
  {
    key: 'UNIT_TREE',
    label: 'Their units and below',
    help: 'Units they head or belong to, every unit under them, and their reports.'
  },
  {
    key: 'OWN_UNIT',
    label: 'Own unit only',
    help: 'Their own unit and their direct reports.'
  },
  {
    key: 'SELF',
    label: 'Only themselves',
    help: 'Sees only their own records.'
  }
];

export const listRoles = () => ihttps.get('admin/roles', auth());
export const listPermissions = () =>
  ihttps.get('admin/roles/permissions', auth());
export const createRole = (body: Partial<CompanyRole>) =>
  ihttps.post('admin/roles', body, auth());
export const updateRole = (id: number, body: Partial<CompanyRole>) =>
  ihttps.put(`admin/roles/${id}`, body, auth());
export const deleteRole = (id: number) =>
  ihttps.delete(`admin/roles/${id}`, auth());

/* ---------- Leave types of my company ---------- */

export type CompanyLeaveType = {
  id: string;
  name: string;
  description: string;
  standardDays: number;
  defaultBalanceDay: number;
  enabled: boolean;
  /** Added by the company itself (can be renamed and deleted). */
  custom?: boolean;
};

export const listCompanyLeaveTypes = () =>
  ihttps.get('admin/leave-types', auth());
export const updateCompanyLeaveType = (
  id: string,
  body: {
    defaultBalanceDay?: number;
    enabled?: boolean;
    name?: string;
    description?: string;
  }
) => ihttps.put(`admin/leave-types/${id}`, body, auth());
export const createCompanyLeaveType = (body: {
  name: string;
  description: string;
  defaultBalanceDay: number;
}) => ihttps.post('admin/leave-types', body, auth());
export const deleteCompanyLeaveType = (id: string) =>
  ihttps.delete(`admin/leave-types/${id}`, auth());

export const BASE_ROLE_LABEL: Record<string, string> = {
  USER: 'Employee',
  MANAGER_ADMIN: 'Manager',
  HR_ADMIN: 'HR Admin',
  CEO: 'CEO'
};

/** Sidebar entries each permission unlocks. */
export const PERMISSION_NAV: Record<string, string[]> = {
  'leave.manage': ['leavems'],
  'overtime.manage': ['otms'],
  'attendance.manage': ['attms'],
  // Leave, overtime and attendance operations are sections of Settings
  'leave.policy': ['snp'],
  'overtime.policy': ['snp'],
  'attendance.policy': ['snp'],
  // the org chart is in My workspace; editing units, jobs and workflows is in Settings
  'employees.manage': ['employees', 'organization', 'snp'],
  'departments.manage': ['organization', 'snp'],
  'jobs.manage': ['organization', 'snp'],
  'workflows.manage': ['organization', 'snp'],
  // User Management is the Accounts tab of Employee Management
  'users.manage': ['employees'],
  // Roles & permissions is a tab of Settings
  'roles.manage': ['snp'],
  'policies.manage': ['snp'],
  'settings.manage': ['snp']
};
