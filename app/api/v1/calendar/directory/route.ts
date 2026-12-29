import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { directory } from '@/lib/server/calendar/calendar-service';

/** GET /api/v1/calendar/directory: people and units of my company, to invite. */
export const GET = route(async (_req, { user }) =>
  ok(await directory(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
