import { route } from '@/lib/server/route';
import { badRequest, readJson } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import { updateOvertimeBalance } from '@/lib/server/overtime/overtime-balance-service';
import {
  doubleOrNull,
  intOrNull,
  UNREADABLE,
  wrapped
} from '@/lib/server/overtime/input';

/** OvertimeBalanceController: PUT /admin/overtime_balance/user/{loginId} { month, year, monthlyLimitHours? } */
export const PUT = route(async (req, { user, params }) => {
  let loginId = String(params.loginId ?? '');
  if (loginId.includes('%')) {
    try {
      loginId = decodeURIComponent(loginId);
    } catch {
      /* keep as is */
    }
  }
  const body = await readJson<Record<string, unknown> | null>(req);
  if (body == null || typeof body !== 'object' || Array.isArray(body))
    throw badRequest(UNREADABLE);
  const request = {
    month: intOrNull(body.month),
    year: intOrNull(body.year),
    monthlyLimitHours: doubleOrNull(body.monthlyLimitHours)
  };
  await requirePermission(user, 'overtime.policy');
  return wrapped(
    'Failed to update overtime balance: ',
    'Overtime balance updated successfully',
    () => updateOvertimeBalance(user, loginId, request)
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
