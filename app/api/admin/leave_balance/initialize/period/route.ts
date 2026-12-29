import { route } from '@/lib/server/route';
import { badRequest, ok, readJson } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import {
  initialLeaveBalancePeriod,
  isIsoDate,
  LeaveArgumentError
} from '@/lib/server/leave/leave-balance-service';

/** POST /admin/leave_balance/initialize/period {startDate, endDate} (same year) — leave.policy. */
export const POST = route(async (req, { user }) => {
  await requirePermission(user, 'leave.policy');
  const body = (await readJson<Record<string, unknown>>(req)) ?? {};
  const from = body.startDate ?? '';
  const until = body.endDate ?? '';
  if (!isIsoDate(from) || !isIsoDate(until))
    throw badRequest('Choose a start date and an expiry date.');
  try {
    const n = await initialLeaveBalancePeriod(user, from, until);
    return ok(n, 'Leave balances generated.');
  } catch (e) {
    if (e instanceof LeaveArgumentError) throw badRequest(e.message);
    throw e;
  }
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
