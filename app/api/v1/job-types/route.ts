import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import * as JobTypes from '@/lib/server/overtime/job-type-service';

/** JobTypeController: GET /v1/job-types (with headcount) · POST /v1/job-types { name, monthlyLimitHours, weekendMaxHours, isDefault? } */
export const GET = route(async (_req, { user }) =>
  ok(await JobTypes.list(user), 'OK')
);

export const POST = route(async (req, { user }) => {
  const body = (await readJson<Record<string, unknown> | null>(req)) ?? {};
  return ok(await JobTypes.save(user, null, body), 'Job type added.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
