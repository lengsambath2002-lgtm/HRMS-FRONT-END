import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { removeByLoginId } from '@/lib/server/employee/employee-service';
import { pathVar } from '@/lib/server/employee/params';

/**
 * UserManagementController: PUT /admin/user_management/users/{loginId}/remove — deactivates the employee,
 * takes them off check-in and removes their devices (refuses yourself and the last HR admin).
 */
export const PUT = route(async (_req, { user, params }) => {
  await removeByLoginId(user, pathVar(params, 'loginId'));
  return ok(null, 'removed user successfully.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
