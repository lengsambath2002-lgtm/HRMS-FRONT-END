import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { submit } from '@/lib/server/requests/engine';

/** POST /v1/requests {docId | formId, values}: send a request; answers the created request (detail shape). */
export const POST = route(async (req, { user }) =>
  ok(await submit(user, await readJson(req)), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
