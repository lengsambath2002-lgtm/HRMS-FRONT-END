import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as admin from '@/lib/server/account/account-admin-service';
import {
  optionalJsonObject,
  pathParam,
  text
} from '@/lib/server/account/route-helpers';

/** POST /api/platform/companies/{orgId}/users/{userId}/reset-password — email a temporary password; body {reason}. */
export const POST = route(async (req, { user, params }) => {
  const b = await optionalJsonObject(req);
  return ok(
    await admin.platformResetPassword(
      user,
      pathParam(params, 'id'),
      pathParam(params, 'userId'),
      b == null ? null : text(b, 'reason')
    ),
    'A temporary password was emailed.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
