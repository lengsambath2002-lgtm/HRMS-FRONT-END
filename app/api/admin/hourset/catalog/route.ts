import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { getAllHourset } from '@/lib/server/schedule/hour-set-service';
import { listAllWorkHour } from '@/lib/server/schedule/work-hour-set-service';

/** HourSetController GET /admin/hourset/catalog: { hourSets, workTypes } of my company. */
export const GET = route(async (_req, { user }) => {
  const hourSets = await getAllHourset(user);
  const workTypes = await listAllWorkHour(user);
  return ok({ hourSets, workTypes }, 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
