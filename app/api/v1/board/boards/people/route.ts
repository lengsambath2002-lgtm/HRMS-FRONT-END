import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as Setup from '@/lib/server/board/board-setup-service';

/** GET /api/v1/board/boards/people (HR) */
export const GET = route(async (_req, { user }) =>
  ok(await Setup.people(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
