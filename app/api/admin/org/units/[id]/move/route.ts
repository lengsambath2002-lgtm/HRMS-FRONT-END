import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { move } from '@/lib/server/org/org-unit-service';
import { bodyLong, idParam } from '@/lib/server/org/common';

/** PUT /api/admin/org/units/{id}/move: parentId (null = top level) and index among the new siblings. */
export const PUT = route(async (req, { user, params }) => {
  const id = idParam(params.id);
  const body = (await readJson<Record<string, unknown>>(req)) ?? {};
  const parentId = bodyLong(body.parentId, 'parentId');
  const index = body.index == null ? null : bodyLong(body.index, 'index');
  return ok(await move(user, id, parentId, index), 'Unit moved.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
