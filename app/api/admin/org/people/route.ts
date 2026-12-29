import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { people } from '@/lib/server/org/org-unit-service';
import { filter } from '@/lib/server/core/org-scope';

/** GET /api/admin/org/people?q=: employees with their unit (reader's scope). */
export const GET = route(async (req, { user }) => {
  const list = await people(user, req.nextUrl.searchParams.get('q'));
  return ok(await filter(user, list, (m) => m.id as number), 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
