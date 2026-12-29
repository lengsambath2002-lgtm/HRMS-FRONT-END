import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Board from '@/lib/server/board/board-service';
import { longParam } from '@/lib/server/board/params';

/** GET /api/v1/board/{id}: one post with its comments; marks it read */
export const GET = route(async (_req, { user, params }) =>
  ok(await Board.get(user, longParam(params.id, 'id')), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
