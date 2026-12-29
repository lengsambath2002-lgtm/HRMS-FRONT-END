import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { recent } from '@/lib/server/org/assignment-service';
import { filter } from '@/lib/server/core/org-scope';
import { numParam } from '@/lib/server/org/common';

/** GET /api/admin/org/assignments/recent?limit=20 */
export const GET = route(async (req, { user }) => {
  const limit = numParam(req.nextUrl.searchParams.get('limit'), 'limit') ?? 20;
  return ok(
    await filter(user, await recent(user, limit), (m) => m.userId as number),
    'OK'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
