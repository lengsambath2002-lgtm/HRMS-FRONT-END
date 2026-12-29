import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as admins from '@/lib/server/platform/platform-admin-service';
import { pathParam } from '@/lib/server/account/route-helpers';

/** DELETE /api/platform/admins/{orgId}/{userId} — remove platform admin rights (one always remains). */
export const DELETE = route(async (_req, { user, params }) => {
  await admins.revoke(
    user,
    pathParam(params, 'orgId'),
    pathParam(params, 'userId')
  );
  return ok(null, 'Platform admin removed.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
