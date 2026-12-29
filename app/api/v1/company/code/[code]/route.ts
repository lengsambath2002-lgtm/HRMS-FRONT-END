import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as signup from '@/lib/server/account/signup-service';
import { pathParam } from '@/lib/server/account/route-helpers';

/** GET /api/v1/company/code/{code} — company name and departments for a company code (public). */
export const GET = route.public(async (_req, { params }) =>
  ok(await signup.companyByCode(pathParam(params, 'code')), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
