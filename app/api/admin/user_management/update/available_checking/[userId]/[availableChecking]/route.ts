import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { updateAvailableChecking } from '@/lib/server/core/user-service';
import { caught, longVar, pathVar } from '@/lib/server/employee/params';

/** UserManagementController: PUT /admin/user_management/update/available_checking/{userId}/{availableChecking} */
export const PUT = route(async (_req, { user, params }) => {
  const userId = longVar(params, 'userId');
  const value = pathVar(params, 'availableChecking');
  return caught(
    async () =>
      ok(
        await updateAvailableChecking(user, userId, value),
        'Update available checking successfully'
      ),
    (e) =>
      e.status === 400
        ? { status: 400, message: 'Invalid input: ' + e.message }
        : {
            status: 500,
            message: 'Fail to update available checking: ' + e.message
          }
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
