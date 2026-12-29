import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Board from '@/lib/server/board/board-service';
import { longParam } from '@/lib/server/board/params';

/** PUT /api/v1/board/{id}/reactions/{type}: add or take back my reaction */
export const PUT = route(async (_req, { user, params }) => {
  const id = longParam(params.id, 'id');
  const type = Array.isArray(params.type) ? params.type[0] : params.type;
  return ok(await Board.toggleReaction(user, id, type ?? null), 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
