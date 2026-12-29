import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { list, save } from '@/lib/server/schedule/schedule-kind-service';
import { asObject } from '@/lib/server/attendance/util';

/** WorkScheduleController GET /v1/schedules/kinds: { id, name, basis, schedules } */
export const GET = route(async (_req, { user }) => ok(await list(user), 'OK'));

/** POST /v1/schedules/kinds { name, basis } */
export const POST = route(async (req, { user }) =>
  ok(await save(user, null, asObject(await readJson(req))), 'Kind added.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
