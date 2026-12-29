import { route } from '@/lib/server/route';
import { okPaged } from '@/lib/server/http';
import { mine } from '@/lib/server/requests/engine';
import { listQuery } from '@/lib/server/requests/http';

/** GET /v1/requests/mine ?docId&status&startDate&endDate&page&size&sortDirection: {items, counts} + pagination. */
export const GET = route(async (req, { user }) => {
  const r = await mine(user, listQuery(req));
  return okPaged(r.payload, r.pagination, 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
