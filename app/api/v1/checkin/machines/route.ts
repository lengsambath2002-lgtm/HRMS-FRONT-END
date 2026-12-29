import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { saveMachine } from '@/lib/server/checkin/check-in-service';
import { asObject } from '@/lib/server/attendance/util';

/** CheckInController POST /v1/checkin/machines: the reply carries the machine key once. */
export const POST = route(async (req, { user }) =>
  ok(
    await saveMachine(user, null, asObject(await readJson(req))),
    'Machine added.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
