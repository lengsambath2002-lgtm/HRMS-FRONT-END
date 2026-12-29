import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { getAllPositions } from '@/lib/server/core/user-service';
import { caught } from '@/lib/server/employee/params';

/** UserSummaryController: GET /summary/positions — distinct positions of my company. */
export const GET = route(async (_req, { user }) =>
  caught(
    async () =>
      ok(await getAllPositions(user), 'Get all positions successfully'),
    (e) => ({ status: 500, message: 'Failed to get positions: ' + e.message })
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
