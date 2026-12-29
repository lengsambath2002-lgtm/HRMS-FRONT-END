import { route } from '@/lib/server/route';
import { envelope, ok } from '@/lib/server/http';
import {
  createHourSet,
  hourSetFailure
} from '@/lib/server/schedule/hour-set-service';
import { hoursetBody } from '../hourset-body';

/** HourSetController POST /admin/hourset/createHours { startWorkTime, endWorkTime, workHourSetId } */
export const POST = route(async (req, { user }) => {
  const dto = await hoursetBody(req);
  if (dto instanceof Response) return dto;
  try {
    return ok(await createHourSet(user, dto), 'Create hourSet successfully');
  } catch (e) {
    const f = hourSetFailure(e, 'Fail to Create hourSet: ');
    return envelope(
      { status: false, statusCode: f.status, message: f.message },
      f.status
    );
  }
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
