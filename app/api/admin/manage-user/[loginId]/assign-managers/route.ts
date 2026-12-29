import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requireAnyPermission } from '@/lib/server/core/role-service';
import {
  assignManagers,
  filterValidRequests,
  updateAssignManagers
} from '@/lib/server/employee/manage-user-service';
import { listVar, optionalJson } from '@/lib/server/employee/params';

/**
 * ManageUserController (mapped "admin/manage-user"): assign managers to one or more users (comma-separated login
 * ids). Body: [{managerLoginId, level}] — invalid/placeholder entries are dropped; none left = remove all managers.
 */
export const POST = route(async (req, { user, params }) => {
  const loginIds = listVar(params, 'loginId');
  const body = await optionalJson(req);
  await requireAnyPermission(user, 'employees.manage', 'workflows.manage');
  const result = await assignManagers(
    user,
    loginIds,
    filterValidRequests(body)
  );
  return ok(result, 'Manager assignment completed successfully');
});

export const PUT = route(async (req, { user, params }) => {
  const loginIds = listVar(params, 'loginId');
  const body = await optionalJson(req);
  await requireAnyPermission(user, 'employees.manage', 'workflows.manage');
  const result = await updateAssignManagers(
    user,
    loginIds,
    filterValidRequests(body)
  );
  return ok(result, 'Update assign manager to user successfully');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
