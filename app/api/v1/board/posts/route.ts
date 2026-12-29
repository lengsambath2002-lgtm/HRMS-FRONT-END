import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Board from '@/lib/server/board/board-service';
import { readMap } from '@/lib/server/board/params';

/** POST /api/v1/board/posts */
export const POST = route(async (req, { user }) =>
  ok(await Board.createPost(user, await readMap(req)), 'Posted.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
