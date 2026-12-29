import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Board from '@/lib/server/board/board-service';
import { javaString } from '@/lib/server/board/board-setup-service';
import { longParam, readMap } from '@/lib/server/board/params';

/** PUT /api/v1/board/boards/{id}/pin: { pinned } */
export const PUT = route(async (req, { user, params }) => {
  const id = longParam(params.id, 'id');
  const body = await readMap(req);
  // Boolean.parseBoolean(String.valueOf(body.get("pinned")))
  const pinned = javaString(body.pinned).toLowerCase() === 'true';
  return ok(
    await Board.pin(user, id, pinned),
    pinned ? 'Board pinned.' : 'Board unpinned.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
