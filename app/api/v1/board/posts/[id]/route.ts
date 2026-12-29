import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Board from '@/lib/server/board/board-service';
import { longParam, readMap } from '@/lib/server/board/params';

/** PUT /api/v1/board/posts/{id} */
export const PUT = route(async (req, { user, params }) => {
  const id = longParam(params.id, 'id');
  return ok(
    await Board.updatePost(user, id, await readMap(req)),
    'Post saved.'
  );
});

/** DELETE /api/v1/board/posts/{id} */
export const DELETE = route(async (_req, { user, params }) => {
  await Board.deletePost(user, longParam(params.id, 'id'));
  return ok(null, 'Post deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
