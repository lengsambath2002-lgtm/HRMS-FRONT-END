import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { create, list } from '@/lib/server/core/role-service';
import { jsonObject } from '@/lib/server/employee/params';

/** CompanyRoleController: GET /admin/roles (roles of my company with member counts). */
export const GET = route(async (_req, { user }) => ok(await list(user), 'OK'));

/** POST /admin/roles: name, description, baseRole, permissions. */
export const POST = route(async (req, { user }) =>
  ok(await create(user, await jsonObject(req)), 'Role created.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
