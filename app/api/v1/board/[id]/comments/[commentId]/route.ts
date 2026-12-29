import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Board from '@/lib/server/board/board-service';
import { longParam } from '@/lib/server/board/params';

/** DELETE /api/v1/board/{id}/comments/{commentId} */
export const DELETE = route(async (_req, { user, params }) => {
  const id = longParam(params.id, 'id');
  const commentId = longParam(params.commentId, 'commentId');
  return ok(await Board.deleteComment(user, id, commentId), 'Comment deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
