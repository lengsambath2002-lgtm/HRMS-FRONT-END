import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as company from '@/lib/server/platform/company-service';
import { jsonObject, pathParam } from '@/lib/server/account/route-helpers';

/** GET /api/platform/companies/{id} — company detail with activity figures and units. */
export const GET = route(async (_req, { user, params }) =>
  ok(await company.companyDetail(user, pathParam(params, 'id')), 'OK')
);

/** PUT /api/platform/companies/{id} — edit company name, code or contact details. */
export const PUT = route(async (req, { user, params }) =>
  ok(
    await company.updateCompany(
      user,
      pathParam(params, 'id'),
      await jsonObject(req)
    ),
    'Company updated.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
