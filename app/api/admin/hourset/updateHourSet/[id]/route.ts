import { route } from '@/lib/server/route';
import { envelope, ok } from '@/lib/server/http';
import {
  hourSetFailure,
  updateHourSet
} from '@/lib/server/schedule/hour-set-service';
import { pathId } from '@/lib/server/attendance/util';
import { hoursetBody } from '../../hourset-body';

/** HourSetController PUT /admin/hourset/updateHourSet/{id} */
export const PUT = route(async (req, { user, params }) => {
  const id = pathId(params, 'id');
  const dto = await hoursetBody(req);
  if (dto instanceof Response) return dto;
  try {
    return ok(
      await updateHourSet(user, dto, id),
      'Update  hourSet successfully'
    );
  } catch (e) {
    const f = hourSetFailure(e, 'Fail to Update  hourSet: ');
    return envelope(
      { status: false, statusCode: f.status, message: f.message },
      f.status
    );
  }
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
