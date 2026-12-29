import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { detail } from '@/lib/server/requests/engine';
import { idParam } from '@/lib/server/requests/http';

/** GET /v1/requests/{id}: one request with steps, events and fields (sender, approver, cc, HR, company scope). */
export const GET = route(async (_req, { user, params }) =>
  ok(await detail(user, idParam(params)), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
