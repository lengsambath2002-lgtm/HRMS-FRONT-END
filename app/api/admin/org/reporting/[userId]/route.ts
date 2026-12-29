import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { forPerson } from '@/lib/server/org/reporting-service';
import { idParam } from '@/lib/server/org/common';

/** GET /api/admin/org/reporting/{userId}: managers up the line and reports. */
export const GET = route(async (_req, { user, params }) =>
  ok(await forPerson(user, idParam(params.userId, 'userId')), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
