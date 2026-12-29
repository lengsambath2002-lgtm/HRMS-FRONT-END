import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { reorder } from '@/lib/server/requests/forms';

/** PUT /v1/request-forms/order {ids}: new order of the forms (settings.manage). */
export const PUT = route(async (req, { user }) => {
  const body = await readJson<{ ids?: unknown }>(req);
  return ok(await reorder(user, body?.ids), 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
