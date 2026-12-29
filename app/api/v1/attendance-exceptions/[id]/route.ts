import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import {
  deleteException,
  update
} from '@/lib/server/attendance/attendance-exception-service';
import { asObject, pathId } from '@/lib/server/attendance/util';

/** AttendanceExceptionController PUT /v1/attendance-exceptions/{id} */
export const PUT = route(async (req, { user, params }) => {
  const id = pathId(params, 'id');
  return ok(
    await update(user, id, asObject(await readJson(req))),
    'Exception saved.'
  );
});

/** DELETE /v1/attendance-exceptions/{id} */
export const DELETE = route(async (_req, { user, params }) => {
  await deleteException(user, pathId(params, 'id'));
  return ok(null, 'Exception deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
