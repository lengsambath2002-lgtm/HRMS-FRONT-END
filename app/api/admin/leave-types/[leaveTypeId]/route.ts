import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import {
  deleteCompanyLeaveType,
  updateCompanyLeaveType
} from '@/lib/server/leave/company-leave-types';

const idOf = (v: string | string[] | undefined) =>
  String(Array.isArray(v) ? v[0] : v ?? '');

/** PUT /admin/leave-types/{leaveTypeId} {defaultBalanceDay?, enabled?, name?, description?} (leave.policy). */
export const PUT = route(async (req, { user, params }) => {
  const body = (await readJson<Record<string, unknown>>(req)) ?? {};
  return ok(
    await updateCompanyLeaveType(user, idOf(params.leaveTypeId), body),
    'Leave type updated.'
  );
});

/** DELETE /admin/leave-types/{leaveTypeId} — only a type my company added, while nothing uses it. */
export const DELETE = route(async (_req, { user, params }) =>
  ok(
    await deleteCompanyLeaveType(user, idOf(params.leaveTypeId)),
    'Leave type deleted.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
