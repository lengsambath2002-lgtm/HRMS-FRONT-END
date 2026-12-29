import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as company from '@/lib/server/platform/company-service';
import {
  optionalJsonObject,
  pathParam,
  text
} from '@/lib/server/account/route-helpers';

/** POST /api/platform/companies/{id}/suspend — body (optional): {reason}. */
export const POST = route(async (req, { user, params }) => {
  const b = await optionalJsonObject(req);
  return ok(
    await company.suspendCompany(
      user,
      pathParam(params, 'id'),
      b == null ? null : text(b, 'reason')
    ),
    'Company suspended.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
