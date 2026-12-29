import { route } from '@/lib/server/route';
import { badRequest, ok } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import { removeLeaveBalance } from '@/lib/server/leave/leave-balance-service';
import { parseIntParam } from '@/lib/server/leave/route-helpers';

/** DELETE /admin/leave_balance/delete/leave_balance?year=2026 — leave.policy; 404 "Leave balance does not exist". */
export const DELETE = route(async (req, { user }) => {
  const raw = req.nextUrl.searchParams.get('year');
  if (raw == null)
    throw badRequest(
      "Required request parameter 'year' for method parameter type int is not present"
    );
  const year = parseIntParam(raw, 'year');
  await requirePermission(user, 'leave.policy');
  await removeLeaveBalance(user, year);
  return ok(null, 'Delete leave balance successfully!');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
