import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as auth from '@/lib/server/account/local-auth-service';
import { optionalPrincipal } from '@/lib/server/account/optional-principal';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/forgot-password — email a password-reset code (public). */
export const POST = route.public(async (req) => {
  const b = await jsonObject(req);
  const p = await optionalPrincipal(req);
  return ok(
    await auth.sendOtp(
      text(b, 'userId'),
      text(b, 'useInttId'),
      auth.PURPOSE_RESET,
      p
    ),
    'If this account exists, we sent a code to its email.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
