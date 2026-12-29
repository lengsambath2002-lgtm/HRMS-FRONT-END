import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as auth from '@/lib/server/account/local-auth-service';
import { optionalPrincipal } from '@/lib/server/account/optional-principal';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/verify — sign in with an emailed code (public; "optCode" accepted too). */
export const POST = route.public(async (req) => {
  const b = await jsonObject(req);
  const code =
    text(b, 'otpCode') != null ? text(b, 'otpCode') : text(b, 'optCode');
  const p = await optionalPrincipal(req);
  return ok(
    await auth.loginWithOtp(text(b, 'userId'), text(b, 'useInttId'), code, p),
    'Signed in successfully.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
