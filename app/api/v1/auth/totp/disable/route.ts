import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as authenticator from '@/lib/server/account/authenticator-service';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/totp/disable — turn the authenticator app off with a current code. */
export const POST = route(async (req, { user }) => {
  const b = await jsonObject(req);
  return ok(
    await authenticator.disable(user, text(b, 'code')),
    'Authenticator app turned off.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
