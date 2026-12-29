import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { getDepartmentsByOrganization } from '@/lib/server/org/department-service';

/** GET /api/admin/department/organization/findAllDepartment: departments with active employees. */
export const GET = route(async (_req, { user }) =>
  ok(
    await getDepartmentsByOrganization(user),
    'Get all  department  successfully'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
