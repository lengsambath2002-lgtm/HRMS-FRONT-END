import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { decide } from '@/lib/server/requests/engine';
import { idParam } from '@/lib/server/requests/http';

/** POST /v1/approvals/{id}/decide {decision: APPROVED|REJECTED, comment}: answers the request (detail shape). */
export const POST = route(async (req, { user, params }) =>
  ok(await decide(user, idParam(params), await readJson(req)), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
