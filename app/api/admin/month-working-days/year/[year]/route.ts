import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { getByYear } from '@/lib/server/schedule/month-working-days-service';
import { pathId } from '@/lib/server/attendance/util';

/** AdminMonthWorkingDaysController GET /admin/month-working-days/year/{year} */
export const GET = route(async (_req, { user, params }) =>
  ok(await getByYear(user, pathId(params, 'year')), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
