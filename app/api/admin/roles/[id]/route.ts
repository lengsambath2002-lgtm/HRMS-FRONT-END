import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { deleteRole, update } from '@/lib/server/core/role-service';
import { jsonObject, longVar } from '@/lib/server/employee/params';

/** CompanyRoleController: PUT /admin/roles/{id} */
export const PUT = route(async (req, { user, params }) => {
  const id = longVar(params, 'id');
  return ok(await update(user, id, await jsonObject(req)), 'Role updated.');
});

/** DELETE /admin/roles/{id} */
export const DELETE = route(async (_req, { user, params }) => {
  await deleteRole(user, longVar(params, 'id'));
  return ok(null, 'Role deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
