import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { counts } from '@/lib/server/requests/engine';

/** GET /v1/approvals/counts: {open, byKind} of requests waiting for my decision (badges). */
export const GET = route(async (_req, { user }) =>
  ok(await counts(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
