import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import { initialLeaveBalance } from '@/lib/server/leave/leave-balance-service';
import {
  leaveBalanceTry,
  parseIntParam
} from '@/lib/server/leave/route-helpers';

/** POST /admin/leave_balance/initialize/leave_balance/{year} — leave.policy. */
export const POST = route(async (_req, { user, params }) => {
  const year = parseIntParam(params.year, 'year');
  await requirePermission(user, 'leave.policy');
  return leaveBalanceTry(async () => {
    await initialLeaveBalance(user, year);
    return ok(null, 'Leave balance initialized successfully ');
  }, 'Failed to initialize leave balance: ');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
