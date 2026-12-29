import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requireSelfOrAnyPermission } from '@/lib/server/core/role-service';
import { getLeaveBalancesByUser } from '@/lib/server/leave/leave-balance-service';
import {
  leaveBalanceTry,
  parseIntParam
} from '@/lib/server/leave/route-helpers';

/** GET /admin/leave_balance/get/leave_balance/{userId} — the employee themselves, or leave.policy / leave.manage / employees.manage. */
export const GET = route(async (_req, { user, params }) => {
  const userId = parseIntParam(params.userId, 'userId');
  await requireSelfOrAnyPermission(
    user,
    userId,
    null,
    'leave.policy',
    'leave.manage',
    'employees.manage'
  );
  return leaveBalanceTry(
    async () =>
      ok(
        await getLeaveBalancesByUser(user, userId),
        'Get  leave_balance successfully'
      ),
    'Fail to Get  leave_balance'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
