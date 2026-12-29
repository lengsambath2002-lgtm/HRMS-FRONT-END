import { route } from '@/lib/server/route';
import { envelope, ok } from '@/lib/server/http';
import {
  deleteHourSetById,
  hourSetFailure
} from '@/lib/server/schedule/hour-set-service';
import { pathId } from '@/lib/server/attendance/util';

/** HourSetController DELETE /admin/hourset/delete-hourSet/{id} */
export const DELETE = route(async (_req, { user, params }) => {
  const id = pathId(params, 'id');
  try {
    await deleteHourSetById(user, id);
    return ok(null, 'Delete hourset by id successfully');
  } catch (e) {
    const f = hourSetFailure(e, 'Fail to delete hourset by id: ', true);
    return envelope(
      { status: false, statusCode: f.status, message: f.message },
      f.status
    );
  }
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
