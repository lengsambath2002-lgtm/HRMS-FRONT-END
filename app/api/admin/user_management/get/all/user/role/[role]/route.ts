import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requireAnyPermission } from '@/lib/server/core/role-service';
import { getAllUserHasRole } from '@/lib/server/core/user-service';
import { caught, pathVar, roleOf } from '@/lib/server/employee/params';

/** UserManagementController: GET /admin/user_management/get/all/user/role/{role} */
export const GET = route(async (_req, { user, params }) => {
  const role = roleOf(pathVar(params, 'role'));
  await requireAnyPermission(
    user,
    'employees.manage',
    'users.manage',
    'departments.manage',
    'workflows.manage'
  );
  return caught(
    async () =>
      ok(
        await getAllUserHasRole(user, role),
        'Get all User by role  successfully'
      ),
    (e) => ({
      status: 500,
      message: 'Fail to Get all User by role: ' + e.message
    })
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
