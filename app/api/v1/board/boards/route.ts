import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Setup from '@/lib/server/board/board-setup-service';
import { readMap } from '@/lib/server/board/params';

/** GET /api/v1/board/boards (HR) */
export const GET = route(async (_req, { user }) =>
  ok(await Setup.list(user), 'OK')
);

/** POST /api/v1/board/boards (HR) */
export const POST = route(async (req, { user }) =>
  ok(await Setup.create(user, await readMap(req)), 'Board added.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
