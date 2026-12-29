import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { create } from '@/lib/server/calendar/calendar-service';
import { readObject } from '@/lib/server/calendar/body';

/** POST /api/v1/calendar/events: a meeting (anyone) or a company event / holiday (HR). */
export const POST = route(async (req, { user }) =>
  ok(await create(user, await readObject(req)), 'Saved.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
