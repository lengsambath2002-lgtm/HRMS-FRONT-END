import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Setup from '@/lib/server/board/board-setup-service';
import { readMap } from '@/lib/server/board/params';

/** PUT /api/v1/board/boards/order (HR): { ids } */
export const PUT = route(async (req, { user }) =>
  ok(await Setup.reorder(user, await readMap(req)), 'Order saved.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
