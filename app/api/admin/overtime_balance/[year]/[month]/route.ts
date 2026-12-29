import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import { deleteMonth } from '@/lib/server/overtime/overtime-balance-service';
import { pathInt } from '@/lib/server/overtime/input';

/** OvertimeBalanceController: DELETE /admin/overtime_balance/{year}/{month} (start the month again). */
export const DELETE = route(async (_req, { user, params }) => {
  const year = pathInt(params, 'year');
  const month = pathInt(params, 'month');
  await requirePermission(user, 'overtime.policy');
  return ok(await deleteMonth(user, year, month), 'Overtime balances deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
