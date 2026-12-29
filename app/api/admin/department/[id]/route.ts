import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import {
  updateDepartment,
  deleteDepartment
} from '@/lib/server/org/department-service';
import { idParam } from '@/lib/server/org/common';

/** PUT /api/admin/department/{id}: renames a department or changes its code / parent. */
export const PUT = route(async (req, { user, params }) =>
  ok(
    await updateDepartment(
      user,
      idParam(params.id),
      (await readJson(req)) ?? {}
    ),
    'Department updated successfully'
  )
);

/** DELETE /api/admin/department/{id}: deletes an empty department. */
export const DELETE = route(async (_req, { user, params }) => {
  await deleteDepartment(user, idParam(params.id));
  return ok(null, 'Department deleted successfully');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
