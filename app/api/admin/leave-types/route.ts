import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import {
  createCompanyLeaveType,
  listCompanyLeaveTypes
} from '@/lib/server/leave/company-leave-types';

/** GET /admin/leave-types — my company's leave types with their days and on/off (leave.policy). */
export const GET = route(async (_req, { user }) =>
  ok(await listCompanyLeaveTypes(user), 'OK')
);

/** POST /admin/leave-types {name, description, defaultBalanceDay} — a leave type of my company's own. */
export const POST = route(async (req, { user }) => {
  const body = (await readJson<Record<string, unknown>>(req)) ?? {};
  return ok(await createCompanyLeaveType(user, body), 'Leave type added.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
