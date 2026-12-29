import { route } from '@/lib/server/route';
import { badRequest, readJson } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import {
  initializeOvertimeBalance,
  type InitializeOvertimeBalanceRequest
} from '@/lib/server/overtime/overtime-balance-service';
import {
  dateOrNull,
  doubleOrNull,
  intOrNull,
  UNREADABLE,
  wrapped
} from '@/lib/server/overtime/input';

/** OvertimeBalanceController: POST /admin/overtime_balance/initialize → number of records created. */
export const POST = route(async (req, { user }) => {
  const request = toRequest(
    await readJson<Record<string, unknown> | null>(req)
  );
  await requirePermission(user, 'overtime.policy');
  return wrapped(
    'Failed to initialize overtime balance: ',
    (created: number) =>
      'Overtime balance initialized successfully. Records created: ' + created,
    () => initializeOvertimeBalance(user, request)
  );
});

function toRequest(
  body: Record<string, unknown> | null
): InitializeOvertimeBalanceRequest | null {
  if (body == null) return null;
  if (typeof body !== 'object' || Array.isArray(body))
    throw badRequest(UNREADABLE);
  let limits: Record<string, number> | null = null;
  if (body.limitsByJobType != null) {
    if (
      typeof body.limitsByJobType !== 'object' ||
      Array.isArray(body.limitsByJobType)
    )
      throw badRequest(UNREADABLE);
    limits = {};
    for (const [k, v] of Object.entries(
      body.limitsByJobType as Record<string, unknown>
    )) {
      const n = doubleOrNull(v);
      if (n != null) limits[k] = n;
    }
  }
  return {
    year: intOrNull(body.year),
    month: intOrNull(body.month),
    swMonthlyLimitHours: doubleOrNull(body.swMonthlyLimitHours),
    nonSwMonthlyLimitHours: doubleOrNull(body.nonSwMonthlyLimitHours),
    limitsByJobType: limits,
    startDate: dateOrNull(body.startDate),
    endDate: dateOrNull(body.endDate)
  };
}

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
