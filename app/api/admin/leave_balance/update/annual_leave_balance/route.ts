import { route } from '@/lib/server/route';
import { badRequest, ok } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import { updateAnnualLeaveBalanceForLoginIds } from '@/lib/server/leave/leave-balance-service';
import { leaveBalanceTry } from '@/lib/server/leave/route-helpers';

/** PUT /admin/leave_balance/update/annual_leave_balance?login_id=a,b&annual_leave_balance=18 — leave.policy. */
export const PUT = route(async (req, { user }) => {
  const q = req.nextUrl.searchParams;
  // Spring binds List<String> from repeated params and from comma-separated values
  const loginIds = q
    .getAll('login_id')
    .flatMap((v) => v.split(','))
    .map((v) => v.trim())
    .filter((v) => v !== '');
  if (q.getAll('login_id').length === 0) {
    throw badRequest(
      "Required request parameter 'login_id' for method parameter type List is not present"
    );
  }
  const raw = q.get('annual_leave_balance');
  if (raw == null) {
    throw badRequest(
      "Required request parameter 'annual_leave_balance' for method parameter type Double is not present"
    );
  }
  const value = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(value))
    throw badRequest('The annual_leave_balance is not valid.');
  await requirePermission(user, 'leave.policy');
  return leaveBalanceTry(async () => {
    const updated = await updateAnnualLeaveBalanceForLoginIds(
      user,
      loginIds,
      value
    );
    return ok(
      updated,
      `Annual leave balance updated successfully for ${updated.length} users`
    );
  }, 'Failed to update annual leave balance: ');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
