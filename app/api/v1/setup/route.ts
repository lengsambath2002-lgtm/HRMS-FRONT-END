import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as setup from '@/lib/server/account/setup-service';
import { jsonObject } from '@/lib/server/account/route-helpers';

/** POST /api/v1/setup — first-run setup: the platform's company and first platform admin (public). */
export const POST = route.public(async (req) =>
  ok(
    await setup.complete(await jsonObject(req)),
    'Setup complete. You can sign in now.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
