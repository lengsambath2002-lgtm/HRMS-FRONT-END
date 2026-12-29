import { route } from '@/lib/server/route';
import { okPaged } from '@/lib/server/http';
import { approvals } from '@/lib/server/requests/engine';
import { listQuery } from '@/lib/server/requests/http';

/**
 * GET /v1/approvals ?docId&status=OPEN|DONE|APPROVED|REJECTED|CANCELLED|ALL&scope=mine|company&startDate&endDate
 * &dvsn_CD&page&size&sortDirection: {items, counts} + pagination.
 */
export const GET = route(async (req, { user }) => {
  const r = await approvals(user, listQuery(req));
  return okPaged(r.payload, r.pagination, 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
