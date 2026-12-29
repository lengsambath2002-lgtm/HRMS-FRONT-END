import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as activity from '@/lib/server/platform/platform-activity-service';
import { intParam, optionalParam } from '@/lib/server/account/route-helpers';

/** GET /api/platform/activity?orgId&limit=100 — what platform admins did, newest first. */
export const GET = route(async (req, { user }) =>
  ok(
    await activity.list(
      user,
      optionalParam(req, 'orgId'),
      intParam(req, 'limit', 100)
    ),
    'OK'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
