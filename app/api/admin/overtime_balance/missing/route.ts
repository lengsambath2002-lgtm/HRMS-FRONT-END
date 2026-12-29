import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import { missing } from '@/lib/server/overtime/overtime-balance-service';
import { queryInt } from '@/lib/server/overtime/input';

/** OvertimeBalanceController: GET /admin/overtime_balance/missing?year&month → { started, missing: [names] } */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  const year = queryInt(sp, 'year');
  const month = queryInt(sp, 'month');
  await requirePermission(user, 'overtime.policy');
  return ok(await missing(user, year, month), 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
