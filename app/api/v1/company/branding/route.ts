import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as branding from '@/lib/server/platform/branding-service';
import { jsonObject } from '@/lib/server/account/route-helpers';

/** GET /api/v1/company/branding — name, code, logo and colour of my company (any signed-in employee). */
export const GET = route(async (_req, { user }) =>
  ok(await branding.current(user), 'OK')
);

/** PUT /api/v1/company/branding — logo, icon, brandColor, googleDomains, defaultHourSetId (settings.manage). */
export const PUT = route(async (req, { user }) =>
  ok(await branding.update(user, await jsonObject(req)), 'Settings saved.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
