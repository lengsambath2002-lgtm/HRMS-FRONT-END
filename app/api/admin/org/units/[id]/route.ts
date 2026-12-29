import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { update, deleteUnit } from '@/lib/server/org/org-unit-service';
import { idParam } from '@/lib/server/org/common';

/** PUT /api/admin/org/units/{id}: name, code, unitType, description, active, headUserId. */
export const PUT = route(async (req, { user, params }) =>
  ok(
    await update(user, idParam(params.id), await readJson(req)),
    'Unit updated.'
  )
);

/** DELETE /api/admin/org/units/{id}: an empty unit only. */
export const DELETE = route(async (_req, { user, params }) => {
  await deleteUnit(user, idParam(params.id));
  return ok(null, 'Unit deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
