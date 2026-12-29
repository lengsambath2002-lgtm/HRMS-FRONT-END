import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as company from '@/lib/server/platform/company-service';
import { pathParam } from '@/lib/server/account/route-helpers';

/** POST /api/platform/companies/{id}/reactivate */
export const POST = route(async (_req, { user, params }) =>
  ok(
    await company.reactivateCompany(user, pathParam(params, 'id')),
    'Company reactivated.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
