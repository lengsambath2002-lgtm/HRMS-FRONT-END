import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import * as JobTypes from '@/lib/server/overtime/job-type-service';

/** JobTypeController: PUT /v1/job-types/assign { code, userIds } */
export const PUT = route(async (req, { user }) => {
  const body = (await readJson<Record<string, unknown> | null>(req)) ?? {};
  const ids = body.userIds;
  const code = body.code;
  return ok(
    await JobTypes.assign(
      user,
      code == null ? null : String(code),
      Array.isArray(ids) ? ids : null
    ),
    'Job type updated.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
