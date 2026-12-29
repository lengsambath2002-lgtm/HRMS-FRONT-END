import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Board from '@/lib/server/board/board-service';
import { intParam, optLong } from '@/lib/server/board/params';

/** GET /api/v1/board: boards and one page of posts (BoardController.list). */
export const GET = route(async (req, { user }) => {
  const q = req.nextUrl.searchParams;
  const payload = await Board.list(
    user,
    optLong(req, 'boardId'),
    q.get('view'),
    q.get('q'),
    intParam(req, 'page', 0),
    intParam(req, 'size', 20)
  );
  return ok(payload, 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
