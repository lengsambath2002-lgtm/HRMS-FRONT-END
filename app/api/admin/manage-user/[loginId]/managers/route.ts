import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requireSelfOrAnyPermission } from '@/lib/server/core/role-service';
import { getUserWithManagersDto } from '@/lib/server/employee/manage-user-service';
import { listVar } from '@/lib/server/employee/params';

/** ManageUserController: GET /admin/manage-user/{loginId}/managers (yourself, or employees/workflows managers). */
export const GET = route(async (_req, { user, params }) => {
  const loginIds = listVar(params, 'loginId');
  await requireSelfOrAnyPermission(
    user,
    null,
    loginIds.length === 1 ? loginIds[0] : null,
    'employees.manage',
    'workflows.manage'
  );
  return ok(
    await getUserWithManagersDto(user, loginIds),
    'Get managerUser by loginid successfully'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
