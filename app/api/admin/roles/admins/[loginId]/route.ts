import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { addAdmin, removeAdmin } from '@/lib/server/core/role-service';
import { pathVar } from '@/lib/server/employee/params';

/** CompanyRoleController: POST /admin/roles/admins/{loginId} — make an employee an HR admin. */
export const POST = route(async (_req, { user, params }) =>
  ok(await addAdmin(user, pathVar(params, 'loginId')), 'Admin added.')
);

/** DELETE /admin/roles/admins/{loginId} — the company keeps at least one HR admin. */
export const DELETE = route(async (_req, { user, params }) =>
  ok(await removeAdmin(user, pathVar(params, 'loginId')), 'Admin removed.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
