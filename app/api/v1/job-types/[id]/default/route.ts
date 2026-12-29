import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as JobTypes from '@/lib/server/overtime/job-type-service';
import { pathInt } from '@/lib/server/overtime/input';

/** JobTypeController: PUT /v1/job-types/{id}/default */
export const PUT = route(async (_req, { user, params }) => {
  const id = pathInt(params, 'id');
  return ok(
    await JobTypes.setDefault(user, id),
    'New employees will get this job type.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
