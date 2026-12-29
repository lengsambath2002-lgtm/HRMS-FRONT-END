import { route } from '@/lib/server/route';
import { requirePermission } from '@/lib/server/core/role-service';
import { getAllUsersOvertimeBalanceByMonthYear } from '@/lib/server/overtime/overtime-balance-service';
import { queryInt, wrapped } from '@/lib/server/overtime/input';

/** OvertimeBalanceController: GET /admin/overtime_balance/users?month&year */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  const month = queryInt(sp, 'month');
  const year = queryInt(sp, 'year');
  await requirePermission(user, 'overtime.policy');
  return wrapped(
    'Fail to get all users overtime balance: ',
    'Get all users overtime balance successfully',
    () => getAllUsersOvertimeBalanceByMonthYear(user, month, year)
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
