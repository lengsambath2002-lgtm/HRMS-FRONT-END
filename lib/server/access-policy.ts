/**
 * Port of AdminAccessPolicy.java: who may call the admin and approval APIs. An allow-list.
 *
 *  - /api/admin/org/**: the organization module checks permission and scope itself.
 *  - other /api/admin/<area>/**: HR admins, or a company role with the area's permission
 *    (ADMIN_AREAS); areas not listed are for HR admins only. Changing roles needs roles.manage.
 *  - /api/team/<area>/**: HR admins, or a manager/CEO role with the area's "manage" permission
 *    (TEAM_AREAS); areas not listed are refused.
 */
export type Role = 'HR_ADMIN' | 'MANAGER_ADMIN' | 'CEO' | 'USER';

export const ADMIN_AREAS: Record<string, string> = {
  leave_balance: 'leave.policy',
  overtime_balance: 'overtime.policy',
  'month-working-days': 'overtime.policy',
  hourset: 'attendance.policy',
  attendances: 'attendance.manage',
  overtime: 'overtime.manage',
  employees: 'employees.manage',
  department: 'departments.manage',
  user_management: 'users.manage',
  'manage-user': 'users.manage'
};

export const TEAM_AREAS: Record<string, string> = {
  'leave-requests': 'leave.manage',
  'overtime-requests': 'overtime.manage',
  attendance: 'attendance.manage'
};

const firstSegment = (p: string) => {
  const i = p.indexOf('/');
  return i < 0 ? p : p.substring(0, i);
};

/**
 * Null when the request may go on, otherwise the reason it is refused (403).
 * @param path        request path including /api
 * @param permissions company-role permissions, loaded only when needed; null = no company role
 */
export async function deny(
  path: string,
  roles: Set<Role>,
  permissions: () => Promise<Set<string> | null>
): Promise<string | null> {
  const hr = roles.has('HR_ADMIN');
  const managerLike = roles.has('MANAGER_ADMIN') || roles.has('CEO');

  if (path.startsWith('/api/admin/') || path === '/api/admin') {
    const rest =
      path.length > '/api/admin/'.length
        ? path.substring('/api/admin/'.length)
        : '';
    const area = firstSegment(rest);
    if (area === 'org') return null;
    if (hr) return null;
    const needed =
      rest.includes('/role/') || rest.endsWith('/role')
        ? 'roles.manage'
        : ADMIN_AREAS[area];
    if (!needed) return 'Access Denied: HR admins only';
    if (roles.has('USER') && !managerLike) return 'Access Denied';
    const p = await permissions();
    return p && p.has(needed)
      ? null
      : `Access Denied: needs permission ${needed}`;
  }

  if (path.startsWith('/api/team/') || path === '/api/team') {
    const rest =
      path.length > '/api/team/'.length
        ? path.substring('/api/team/'.length)
        : '';
    const needed = TEAM_AREAS[firstSegment(rest)];
    if (!needed) return 'Access Denied';
    if (hr) return null;
    if (!managerLike) return 'Access Denied';
    const p = await permissions();
    if (p === null) return null; // manager/CEO without a company role: the built-in defaults apply
    return p.has(needed) ? null : `Access Denied: needs permission ${needed}`;
  }

  return null;
}
