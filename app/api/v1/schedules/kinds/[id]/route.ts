import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { deleteKind, save } from '@/lib/server/schedule/schedule-kind-service';
import { asObject, pathId } from '@/lib/server/attendance/util';

/** WorkScheduleController PUT /v1/schedules/kinds/{id} */
export const PUT = route(async (req, { user, params }) => {
  const id = pathId(params, 'id');
  return ok(await save(user, id, asObject(await readJson(req))), 'Kind saved.');
});

/** DELETE /v1/schedules/kinds/{id} */
export const DELETE = route(async (_req, { user, params }) =>
  ok(await deleteKind(user, pathId(params, 'id')), 'Kind deleted.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
