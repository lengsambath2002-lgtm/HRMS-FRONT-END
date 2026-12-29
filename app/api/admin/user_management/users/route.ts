import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requireAnyPermission } from '@/lib/server/core/role-service';
import { getAllUser } from '@/lib/server/core/user-service';

/** UserManagementController: GET /admin/user_management/users (all active users of my company). */
export const GET = route(async (_req, { user }) => {
  await requireAnyPermission(user, 'employees.manage', 'users.manage');
  return ok(await getAllUser(user), 'Get All Users successfully');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
