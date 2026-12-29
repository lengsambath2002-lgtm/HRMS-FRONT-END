import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as company from '@/lib/server/platform/company-service';

/** GET /api/platform/companies/stats — company counts by status, active users, sign-ups per week. */
export const GET = route(async (_req, { user }) =>
  ok(await company.companyStats(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
