import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { setHead } from '@/lib/server/org/org-unit-service';
import { bodyLong, idParam } from '@/lib/server/org/common';

/** PUT /api/admin/org/units/{id}/head: userId (null to clear). */
export const PUT = route(async (req, { user, params }) => {
  const id = idParam(params.id);
  const body = (await readJson<Record<string, unknown>>(req)) ?? {};
  const v = body.userId;
  const userId =
    v == null || String(v).trim() === '' ? null : bodyLong(v, 'userId');
  return ok(await setHead(user, id, userId), 'Head updated.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
