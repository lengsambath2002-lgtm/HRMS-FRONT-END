import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { reorderLevels } from '@/lib/server/org/job-catalog-service';

/** PUT /api/admin/org/job-levels/order: ids from most to least senior. */
export const PUT = route(async (req, { user }) =>
  ok(await reorderLevels(user, await readJson(req)), 'Order saved.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
