import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as company from '@/lib/server/platform/company-service';
import { pathParam } from '@/lib/server/account/route-helpers';

/** POST /api/platform/companies/{id}/reopen */
export const POST = route(async (_req, { user, params }) =>
  ok(
    await company.reopenCompany(user, pathParam(params, 'id')),
    'Company reopened.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
