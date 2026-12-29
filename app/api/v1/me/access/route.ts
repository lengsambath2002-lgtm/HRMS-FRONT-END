import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { myAccess } from '@/lib/server/core/role-service';

/** CompanyRoleController: GET /v1/me/access — my role and permissions (which management menus to show). */
export const GET = route(async (_req, { user }) =>
  ok(await myAccess(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
