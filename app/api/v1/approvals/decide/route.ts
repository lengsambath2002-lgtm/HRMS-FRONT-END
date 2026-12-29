import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { decideMany } from '@/lib/server/requests/engine';

/** POST /v1/approvals/decide {ids, decision, comment}: {ok: [ids], okCount, failed: [{id, message}]}. */
export const POST = route(async (req, { user }) =>
  ok(await decideMany(user, await readJson(req)), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
