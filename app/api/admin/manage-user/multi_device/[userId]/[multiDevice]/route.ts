import { route } from '@/lib/server/route';
import { badRequest, ok } from '@/lib/server/http';
import { updateMultiDevice } from '@/lib/server/core/user-service';
import { caught, longVar, pathVar } from '@/lib/server/employee/params';

/** ManageUserController: PUT /admin/manage-user/multi_device/{userId}/{multiDevice} (ON | OFF). */
export const PUT = route(async (_req, { user, params }) => {
  const userId = longVar(params, 'userId');
  const raw = pathVar(params, 'multiDevice').trim();
  if (raw !== 'ON' && raw !== 'OFF')
    throw badRequest('The multiDevice is not valid.');
  return caught(
    async () =>
      ok(
        await updateMultiDevice(user, userId, raw),
        'Multi-device setting updated successfully'
      ),
    (e) => ({
      status: 500,
      message: 'Failed to update multi-device setting: ' + e.message
    })
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
