import { route } from '@/lib/server/route';
import { badRequest, fail, ok, readJson } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import { updateLeaveBalanceForUser } from '@/lib/server/leave/leave-balance-service';
import {
  leaveBalanceTry,
  parseIntParam
} from '@/lib/server/leave/route-helpers';

const UNREADABLE = 'The request could not be read. Check the data you sent.';

/** PUT /admin/leave_balance/update/user/{userId}/leave_balance {leaveTypeBalances: {ANNUAL_LEAVE: 20}, year?} — leave.policy. */
export const PUT = route(async (req, { user, params }) => {
  const userId = parseIntParam(params.userId, 'userId');
  const body = (await readJson<Record<string, unknown>>(req)) ?? {};
  const balances = body.leaveTypeBalances;
  const year = body.year;
  if (
    balances != null &&
    (typeof balances !== 'object' || Array.isArray(balances))
  )
    throw badRequest(UNREADABLE);
  if (year != null && !(typeof year === 'number' && Number.isInteger(year)))
    throw badRequest(UNREADABLE);
  const map = (balances ?? {}) as Record<string, unknown>;
  for (const v of Object.values(map))
    if (v != null && typeof v !== 'number') throw badRequest(UNREADABLE);
  await requirePermission(user, 'leave.policy');
  return leaveBalanceTry(
    async () => {
      if (Object.keys(map).length === 0)
        return fail(400, 'Leave type balances cannot be empty');
      const updated = await updateLeaveBalanceForUser(
        user,
        userId,
        map as Record<string, number | null>,
        (year as number | null | undefined) ?? null
      );
      return ok(updated, 'Leave balance updated successfully');
    },
    'Failed to update leave balance: ',
    'error400'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
