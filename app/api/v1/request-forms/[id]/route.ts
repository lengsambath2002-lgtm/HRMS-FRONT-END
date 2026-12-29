import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { remove, save } from '@/lib/server/requests/forms';
import { idParam } from '@/lib/server/requests/http';

/** PUT /v1/request-forms/{id}: change a form; only the keys sent change (settings.manage). */
export const PUT = route(async (req, { user, params }) =>
  ok(await save(user, idParam(params), await readJson(req)), 'OK')
);

/** DELETE /v1/request-forms/{id}: not built-in ones; requests already sent keep their copy (settings.manage). */
export const DELETE = route(async (_req, { user, params }) => {
  await remove(user, idParam(params));
  return ok(null, 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
