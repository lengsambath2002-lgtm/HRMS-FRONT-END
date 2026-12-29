import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { active, save } from '@/lib/server/requests/forms';

/** GET /v1/request-forms: active forms of my company, system fields merged in. */
export const GET = route(async (_req, { user }) =>
  ok(await active(user), 'OK')
);

/** POST /v1/request-forms: new CUSTOM form (settings.manage). */
export const POST = route(async (req, { user }) =>
  ok(await save(user, null, await readJson(req)), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
