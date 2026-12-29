import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as admins from '@/lib/server/platform/platform-admin-service';
import { requiredParam } from '@/lib/server/account/route-helpers';

/** GET /api/platform/admins/lookup?orgId&userId — who a login ID in a company belongs to. */
export const GET = route(async (req, { user }) =>
  ok(
    await admins.lookup(
      user,
      requiredParam(req, 'orgId'),
      requiredParam(req, 'userId')
    ),
    'OK'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
