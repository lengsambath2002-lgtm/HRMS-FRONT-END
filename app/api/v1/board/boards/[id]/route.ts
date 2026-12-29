import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Setup from '@/lib/server/board/board-setup-service';
import { longParam, optLong, readMap } from '@/lib/server/board/params';

/** PUT /api/v1/board/boards/{id} (HR) */
export const PUT = route(async (req, { user, params }) => {
  const id = longParam(params.id, 'id');
  return ok(await Setup.update(user, id, await readMap(req)), 'Board saved.');
});

/** DELETE /api/v1/board/boards/{id}?moveTo= (HR) */
export const DELETE = route(async (req, { user, params }) => {
  await Setup.deleteBoard(
    user,
    longParam(params.id, 'id'),
    optLong(req, 'moveTo')
  );
  return ok(null, 'Board deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
