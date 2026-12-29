import { route } from '@/lib/server/route';
import { ok, readJson, serverError } from '@/lib/server/http';
import { assign } from '@/lib/server/schedule/work-schedule-service';
import { asObject, longOf } from '@/lib/server/attendance/util';

/** WorkScheduleController PUT /v1/schedules/assign { scheduleId, userIds } */
export const PUT = route(async (req, { user }) => {
  const body = asObject(await readJson(req));
  const sid = body.scheduleId;
  let scheduleId: number | null = null;
  if (!(sid == null || String(sid).trim() === '')) {
    scheduleId = longOf(sid);
    if (scheduleId == null) throw serverError(); // Long.valueOf failed: Spring answered 500
  }
  const ids = Array.isArray(body.userIds) ? body.userIds : null;
  return ok(await assign(user, scheduleId, ids), 'Schedule updated.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
