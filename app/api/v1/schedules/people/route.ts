import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { people } from '@/lib/server/schedule/work-schedule-service';

/** WorkScheduleController GET /v1/schedules/people: active people with their schedule. */
export const GET = route(async (_req, { user }) =>
  ok(await people(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
