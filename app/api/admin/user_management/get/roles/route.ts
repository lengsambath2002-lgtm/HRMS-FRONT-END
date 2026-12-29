import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requireAnyPermission } from '@/lib/server/core/role-service';
import { getAllUniqueRoles } from '@/lib/server/core/user-service';
import { caught } from '@/lib/server/employee/params';

/** UserManagementController: GET /admin/user_management/get/roles (distinct roles held in my company). */
export const GET = route(async (_req, { user }) => {
  await requireAnyPermission(
    user,
    'employees.manage',
    'users.manage',
    'roles.manage'
  );
  return caught(
    async () => ok(await getAllUniqueRoles(user), 'Get roles successfully'),
    (e) => ({ status: 500, message: 'Fail to get roles' + e.message })
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
