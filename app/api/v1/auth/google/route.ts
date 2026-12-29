import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as auth from '@/lib/server/account/local-auth-service';
import { ensureAuthBootstrap } from '@/lib/server/account/auth-account-bootstrap';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/google — sign in with a Google ID token (public). */
export const POST = route.public(async (req) => {
  await ensureAuthBootstrap();
  const b = await jsonObject(req);
  return ok(
    await auth.loginWithGoogle(text(b, 'idToken'), text(b, 'useInttId')),
    'Signed in successfully.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
