import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requireCanSetBaseRoles } from '@/lib/server/core/role-service';
import { updateRole } from '@/lib/server/core/user-service';
import { listVar, rolesVar } from '@/lib/server/employee/params';

/** UserManagementController: PUT /admin/user_management/update/user/{loginIds}/role/{role} (comma lists). */
export const PUT = route(async (_req, { user, params }) => {
  const loginIds = listVar(params, 'loginIds');
  const roles = rolesVar(params, 'role');
  await requireCanSetBaseRoles(user, loginIds, roles);
  return ok(
    await updateRole(user, loginIds, roles),
    'Update User Role Successfully'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
