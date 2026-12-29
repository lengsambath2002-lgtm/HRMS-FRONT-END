import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import {
  deleteMachine,
  saveMachine
} from '@/lib/server/checkin/check-in-service';
import { asObject, pathId } from '@/lib/server/attendance/util';

/** CheckInController PUT /v1/checkin/machines/{id} */
export const PUT = route(async (req, { user, params }) => {
  const id = pathId(params, 'id');
  return ok(
    await saveMachine(user, id, asObject(await readJson(req))),
    'Machine saved.'
  );
});

/** DELETE /v1/checkin/machines/{id} */
export const DELETE = route(async (_req, { user, params }) => {
  await deleteMachine(user, pathId(params, 'id'));
  return ok(null, 'Machine deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
