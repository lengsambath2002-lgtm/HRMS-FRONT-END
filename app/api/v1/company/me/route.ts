import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as company from '@/lib/server/platform/company-service';

/** GET /api/v1/company/me — the signed-in user's company, including the code to share with employees. */
export const GET = route(async (_req, { user }) =>
  ok(await company.myCompany(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
