import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { updateAttendanceById } from '@/lib/server/attendance/attendance-service';
import { asObject, pathId } from '@/lib/server/attendance/util';

/** AdminAttendanceController PUT /admin/attendances/{attendance_id} { hourSetId, scanTimeIn, scanTimeOut } */
export const PUT = route(async (req, { user, params }) => {
  const id = pathId(params, 'attendance_id');
  const body = asObject(await readJson(req));
  return ok(
    await updateAttendanceById(user, id, body),
    'update Attendance successfully'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
