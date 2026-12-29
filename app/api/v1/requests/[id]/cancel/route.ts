import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { cancel } from '@/lib/server/requests/engine';
import { idParam } from '@/lib/server/requests/http';

/** POST /v1/requests/{id}/cancel: the sender withdraws it before the final approval. */
export const POST = route(async (_req, { user, params }) =>
  ok(await cancel(user, idParam(params)), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
