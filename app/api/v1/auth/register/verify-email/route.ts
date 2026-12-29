import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as signup from '@/lib/server/account/signup-service';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/register/verify-email — check the code; returns emailToken for /auth/register (public). */
export const POST = route.public(async (req) => {
  const b = await jsonObject(req);
  return ok(
    await signup.verifySignupEmail(
      text(b, 'companyCode'),
      text(b, 'eml'),
      text(b, 'code')
    ),
    'Email verified.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
