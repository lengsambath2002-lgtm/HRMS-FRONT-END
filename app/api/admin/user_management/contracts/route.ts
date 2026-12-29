import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requireAnyPermission } from '@/lib/server/core/role-service';
import { getAllContracts } from '@/lib/server/employee/contract-service';
import { caught } from '@/lib/server/employee/params';

/** UserManagementController: GET /admin/user_management/contracts (my company's contracts). */
export const GET = route(async (_req, { user }) => {
  await requireAnyPermission(user, 'employees.manage', 'users.manage');
  return caught(
    async () =>
      ok(await getAllContracts(user), 'Get all contract successfully!'),
    (e) => ({ status: 500, message: e.message })
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
