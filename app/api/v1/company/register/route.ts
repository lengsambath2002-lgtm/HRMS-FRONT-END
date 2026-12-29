import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as company from '@/lib/server/platform/company-service';
import { jsonObject } from '@/lib/server/account/route-helpers';

/** POST /api/v1/company/register — company sign-up step 2: company + HR admin, pending approval (public). */
export const POST = route.public(async (req) =>
  ok(
    await company.registerCompany(await jsonObject(req)),
    'Company registered. It is waiting for approval.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
