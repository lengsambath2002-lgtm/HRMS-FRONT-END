import { route } from '@/lib/server/route';
import { notFound, ok } from '@/lib/server/http';
import { getDepartmentsByOrganizationId } from '@/lib/server/org/department-service';

/**
 * GET /api/admin/department/organization/{organizationId}: kept for old callers. The company always
 * comes from the sign-in ("mine" or the own id); another company's id is not found.
 */
export const GET = route(async (_req, { user, params }) => {
  const organizationId = String(params.organizationId);
  if (
    organizationId.toLowerCase() !== 'mine' &&
    organizationId !== user.orgId
  ) {
    throw notFound('Company not found.');
  }
  return ok(
    await getDepartmentsByOrganizationId(user),
    'Get department by organization  successfully'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
