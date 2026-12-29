import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as admins from '@/lib/server/platform/platform-admin-service';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** GET /api/platform/admins — list platform admins. */
export const GET = route(async (_req, { user }) =>
  ok(await admins.list(user), 'OK')
);

/** POST /api/platform/admins — make an existing account a platform admin; body {orgId, userId}. */
export const POST = route(async (req, { user }) => {
  const b = await jsonObject(req);
  return ok(
    await admins.grant(user, text(b, 'orgId'), text(b, 'userId')),
    'Platform admin added.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
