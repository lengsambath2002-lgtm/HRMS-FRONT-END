import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { permissionCatalog } from '@/lib/server/core/role-service';

/** CompanyRoleController: GET /admin/roles/permissions (permissions a role can be given). */
export const GET = route(async () => ok(permissionCatalog(), 'OK'));

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
