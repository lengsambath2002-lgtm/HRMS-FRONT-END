import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as authenticator from '@/lib/server/account/authenticator-service';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/totp/enable — turn the authenticator app on with a first code. */
export const POST = route(async (req, { user }) => {
  const b = await jsonObject(req);
  return ok(
    await authenticator.enable(user, text(b, 'code')),
    'Authenticator app turned on.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
