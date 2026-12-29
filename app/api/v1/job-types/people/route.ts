import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as JobTypes from '@/lib/server/overtime/job-type-service';

/** JobTypeController: GET /v1/job-types/people — active people with their job type code. */
export const GET = route(async (_req, { user }) =>
  ok(await JobTypes.people(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
