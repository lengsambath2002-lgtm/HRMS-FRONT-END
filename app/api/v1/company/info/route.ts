import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as info from '@/lib/server/platform/company-info-service';
import { jsonObject } from '@/lib/server/account/route-helpers';

/** GET /api/v1/company/info — my company's information, HR contact, seal and plan (settings.manage). */
export const GET = route(async (_req, { user }) =>
  ok(await info.get(user), 'OK')
);

/** PUT /api/v1/company/info — update name, taxId, phone, email, address, HR contact, seal (settings.manage). */
export const PUT = route(async (req, { user }) =>
  ok(
    await info.update(user, await jsonObject(req)),
    'Company information saved.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
