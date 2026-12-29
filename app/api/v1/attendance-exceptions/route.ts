import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import {
  create,
  list
} from '@/lib/server/attendance/attendance-exception-service';
import { asObject } from '@/lib/server/attendance/util';

/** AttendanceExceptionController GET /v1/attendance-exceptions: the company's exceptions, newest first. */
export const GET = route(async (_req, { user }) => ok(await list(user), 'OK'));

/** POST /v1/attendance-exceptions { userIds, startDate, endDate, reason } */
export const POST = route(async (req, { user }) => {
  const made = await create(user, asObject(await readJson(req)));
  return ok(
    made,
    made.length === 1
      ? 'Exception added.'
      : `Exception added for ${made.length} people.`
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
