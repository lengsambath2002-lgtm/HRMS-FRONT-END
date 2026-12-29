import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Board from '@/lib/server/board/board-service';
import { longParam } from '@/lib/server/board/params';

/** PUT /api/v1/board/{id}/ack */
export const PUT = route(async (_req, { user, params }) =>
  ok(
    await Board.ack(user, longParam(params.id, 'id')),
    'Thank you for confirming.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
