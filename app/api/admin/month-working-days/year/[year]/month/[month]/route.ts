import { route } from '@/lib/server/route';
import { envelope, ok } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import {
  createOrUpdate,
  deleteMonth
} from '@/lib/server/schedule/month-working-days-service';
import { IllegalArgument } from '@/lib/server/schedule/hour-set-service';
import { intParam, pathId } from '@/lib/server/attendance/util';

/** AdminMonthWorkingDaysController PUT /admin/month-working-days/year/{year}/month/{month}?workingDays= */
export const PUT = route(async (req, { user, params }) => {
  const year = pathId(params, 'year');
  const month = pathId(params, 'month');
  const workingDays = intParam(req, 'workingDays');
  await requirePermission(user, 'overtime.policy');
  try {
    return ok(await createOrUpdate(user, year, month, workingDays), 'Saved');
  } catch (e) {
    if (e instanceof IllegalArgument)
      return envelope(
        { status: false, statusCode: 400, message: e.message },
        400
      );
    throw e;
  }
});

/** DELETE /admin/month-working-days/year/{year}/month/{month} */
export const DELETE = route(async (_req, { user, params }) => {
  const year = pathId(params, 'year');
  const month = pathId(params, 'month');
  await requirePermission(user, 'overtime.policy');
  await deleteMonth(user, year, month);
  return ok(null, 'Deleted');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
