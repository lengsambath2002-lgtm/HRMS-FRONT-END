import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import * as JobTypes from '@/lib/server/overtime/job-type-service';
import { pathInt } from '@/lib/server/overtime/input';

/** JobTypeController: PUT /v1/job-types/{id} { name, monthlyLimitHours, weekendMaxHours, isDefault?, applyToCurrent? } */
export const PUT = route(async (req, { user, params }) => {
  const id = pathInt(params, 'id');
  const body = (await readJson<Record<string, unknown> | null>(req)) ?? {};
  return ok(await JobTypes.save(user, id, body), 'Job type saved.');
});

/** JobTypeController: DELETE /v1/job-types/{id} */
export const DELETE = route(async (_req, { user, params }) => {
  const id = pathInt(params, 'id');
  return ok(await JobTypes.deleteJobType(user, id), 'Job type deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
