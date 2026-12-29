import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Board from '@/lib/server/board/board-service';
import { longParam, readMap } from '@/lib/server/board/params';

/** POST /api/v1/board/{id}/comments: { content } */
export const POST = route(async (req, { user, params }) => {
  const id = longParam(params.id, 'id');
  return ok(
    await Board.addComment(user, id, await readMap(req)),
    'Comment added.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
