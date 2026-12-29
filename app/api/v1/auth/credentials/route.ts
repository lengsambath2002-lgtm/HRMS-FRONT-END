import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as auth from '@/lib/server/account/local-auth-service';
import { ensureAuthBootstrap } from '@/lib/server/account/auth-account-bootstrap';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/credentials — sign in with ID (or email) and password (public). */
export const POST = route.public(async (req) => {
  await ensureAuthBootstrap();
  const b = await jsonObject(req);
  const payload = await auth.loginWithPassword(
    text(b, 'userId'),
    text(b, 'password'),
    text(b, 'useInttId')
  );
  return ok(
    payload,
    payload.mustChangePassword === true
      ? 'Please set a new password.'
      : 'Signed in successfully.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
