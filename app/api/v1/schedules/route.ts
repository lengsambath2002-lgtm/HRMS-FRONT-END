import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { overview } from '@/lib/server/schedule/work-schedule-service';

/** WorkScheduleController GET /v1/schedules: schedules with headcount and the company default. */
export const GET = route(async (_req, { user }) =>
  ok(await overview(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
