import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as company from '@/lib/server/platform/company-service';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** POST /api/v1/company/send-code — company sign-up step 1: email a code to the admin (public). */
export const POST = route.public(async (req) => {
  const b = await jsonObject(req);
  return ok(
    await company.sendSignupCode(text(b, 'eml'), text(b, 'flnm')),
    'Verification code sent.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
