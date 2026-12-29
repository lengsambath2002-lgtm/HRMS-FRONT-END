import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { summary } from '@/lib/server/org/reporting-service';

/** GET /api/admin/org/summary: dashboard numbers. */
export const GET = route(async (_req, { user }) =>
  ok(await summary(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
