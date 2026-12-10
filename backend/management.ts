// Company sign-up, organization management, employee management, departments and company roles.
import ihttps from './ihttp';
import { api } from './BizWeb/inteceptor';

const auth = () => ({
  headers: { Authorization: `Bearer ${localStorage.getItem('tid')}` }
});

/** Reads the backend's error message from an axios error. */
export const errorMessage = (error: any, fallback = 'Something went wrong.') =>
  error?.response?.data?.message || fallback;

// ------------------------------------------------------------- public sign-up

export const sendCompanySignupCode = (eml: string, flnm: string) =>
  api.post('/api/v1/company/send-code', { eml, flnm });

export const registerCompany = (body: Record<string, string>) =>
  api.post('/api/v1/company/register', body);

export const lookupCompanyCode = (code: string) =>
  api.get(`/api/v1/company/code/${encodeURIComponent(code.trim())}`);

export const registerEmployee = (body: Record<string, string>) =>
  api.post('/api/v1/auth/register', body);

// ---------------------------------------------------------------- my company

export const getMyCompany = () => ihttps.get('v1/company/me', auth());
export const getMyAccess = () => ihttps.get('v1/me/access', auth());

// ------------------------------------------------- organization management

export type Company = {
  id: string;
  name: string;
  code: string;
  status: 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'REJECTED';
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
  reason?: string;
  createdAt?: string;
  approvedAt?: string;
  employeeCount: number;
  adminId?: string;
  adminName?: string;
  adminEmail?: string;
};

export const listCompanies = (status?: string) =>
  ihttps.get('platform/companies', { ...auth(), params: status ? { status } : {} });
export const getCompanyStats = () => ihttps.get('platform/companies/stats', auth());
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

export const listEmployees = (params: { q?: string; status?: string; departmentId?: number }) =>
  ihttps.get('admin/employees', { ...auth(), params });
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

export const listDepartments = () => ihttps.get('admin/department/organization/mine', auth());
export const createDepartment = (body: Partial<Department>) =>
  ihttps.post('admin/department', body, auth());
export const updateDepartment = (id: number, body: Partial<Department>) =>
  ihttps.put(`admin/department/${id}`, body, auth());
export const deleteDepartment = (id: number) => ihttps.delete(`admin/department/${id}`, auth());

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
  { key: 'COMPANY', label: 'Whole company', help: 'Sees everyone in the company.' },
  { key: 'UNIT_TREE', label: 'Their units and below', help: 'Units they head or belong to, every unit under them, and their reports.' },
  { key: 'OWN_UNIT', label: 'Own unit only', help: 'Their own unit and their direct reports.' },
  { key: 'SELF', label: 'Only themselves', help: 'Sees only their own records.' }
];

export const listRoles = () => ihttps.get('admin/roles', auth());
export const listPermissions = () => ihttps.get('admin/roles/permissions', auth());
export const createRole = (body: Partial<CompanyRole>) => ihttps.post('admin/roles', body, auth());
export const updateRole = (id: number, body: Partial<CompanyRole>) =>
  ihttps.put(`admin/roles/${id}`, body, auth());
export const deleteRole = (id: number) => ihttps.delete(`admin/roles/${id}`, auth());

/* ---------- Leave types of my company ---------- */

export type CompanyLeaveType = {
  id: string;
  name: string;
  description: string;
  standardDays: number;
  defaultBalanceDay: number;
  enabled: boolean;
};

export const listCompanyLeaveTypes = () => ihttps.get('admin/leave-types', auth());
export const updateCompanyLeaveType = (
  id: string,
  body: { defaultBalanceDay?: number; enabled?: boolean }
) => ihttps.put(`admin/leave-types/${id}`, body, auth());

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
  'leave.policy': ['sdw', 'leavebalances'],
  'employees.manage': ['employees', 'organization'],
  'departments.manage': ['organization'],
  'jobs.manage': ['organization'],
  'workflows.manage': ['organization'],
  'users.manage': ['ums'],
  'roles.manage': ['roles'],
  'devices.manage': ['devicems'],
  'settings.manage': ['snp']
};
