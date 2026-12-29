import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { saveLocation } from '@/lib/server/checkin/check-in-service';
import { asObject } from '@/lib/server/attendance/util';

/** CheckInController POST /v1/checkin/locations */
export const POST = route(async (req, { user }) =>
  ok(
    await saveLocation(user, null, asObject(await readJson(req))),
    'Location added.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
