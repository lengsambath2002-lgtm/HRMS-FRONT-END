import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as auth from '@/lib/server/account/local-auth-service';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/totp/verify — finish signing in with an authenticator app code (public). */
export const POST = route.public(async (req) => {
  const b = await jsonObject(req);
  return ok(
    await auth.loginWithTotp(
      text(b, 'userId'),
      text(b, 'useInttId'),
      text(b, 'code')
    ),
    'Signed in successfully.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
