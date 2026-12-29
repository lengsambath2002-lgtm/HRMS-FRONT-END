import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Board from '@/lib/server/board/board-service';
import { longParam } from '@/lib/server/board/params';

/** POST /api/v1/board/{id}/remind (HR; at most once an hour) */
export const POST = route(async (_req, { user, params }) =>
  ok(await Board.remind(user, longParam(params.id, 'id')), 'Reminder sent.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
