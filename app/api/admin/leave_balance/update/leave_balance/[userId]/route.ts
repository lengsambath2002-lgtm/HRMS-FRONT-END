import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { requirePermission } from '@/lib/server/core/role-service';
import {
  updateUserInformation,
  type UserUpdateInfo
} from '@/lib/server/leave/leave-balance-service';
import {
  leaveBalanceTry,
  parseIntParam
} from '@/lib/server/leave/route-helpers';

/** PUT /admin/leave_balance/update/leave_balance/{userId} (UserUpdateInfoDTO) — leave.policy. */
export const PUT = route(async (req, { user, params }) => {
  const userId = parseIntParam(params.userId, 'userId');
  const body = (await readJson<UserUpdateInfo>(req)) ?? {};
  await requirePermission(user, 'leave.policy');
  return leaveBalanceTry(
    async () =>
      ok(
        await updateUserInformation(user, userId, body),
        'User information updated successfully!'
      ),
    'Failed to update user: ',
    'error400'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
