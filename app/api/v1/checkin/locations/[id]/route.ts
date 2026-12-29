import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import {
  deleteLocation,
  saveLocation
} from '@/lib/server/checkin/check-in-service';
import { asObject, pathId } from '@/lib/server/attendance/util';

/** CheckInController PUT /v1/checkin/locations/{id} */
export const PUT = route(async (req, { user, params }) => {
  const id = pathId(params, 'id');
  return ok(
    await saveLocation(user, id, asObject(await readJson(req))),
    'Location saved.'
  );
});

/** DELETE /v1/checkin/locations/{id} */
export const DELETE = route(async (_req, { user, params }) => {
  await deleteLocation(user, pathId(params, 'id'));
  return ok(null, 'Location deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
