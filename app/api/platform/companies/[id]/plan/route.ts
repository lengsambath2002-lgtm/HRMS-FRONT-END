import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as company from '@/lib/server/platform/company-service';
import { jsonObject, pathParam } from '@/lib/server/account/route-helpers';

/** PUT /api/platform/companies/{id}/plan — plan, employeeLimit (empty = none), trialEndsAt, reason. */
export const PUT = route(async (req, { user, params }) =>
  ok(
    await company.updatePlan(
      user,
      pathParam(params, 'id'),
      await jsonObject(req)
    ),
    'Plan updated.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
