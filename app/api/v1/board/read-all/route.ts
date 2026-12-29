import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Board from '@/lib/server/board/board-service';

/** POST /api/v1/board/read-all */
export const POST = route(async (_req, { user }) =>
  ok(await Board.readAll(user), 'All marked as read.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
