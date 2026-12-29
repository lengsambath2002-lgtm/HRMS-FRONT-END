import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { admins } from '@/lib/server/core/role-service';

/** CompanyRoleController: GET /admin/roles/admins (HR admins of my company). */
export const GET = route(async (_req, { user }) =>
  ok(await admins(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
