import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as auth from '@/lib/server/account/local-auth-service';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/otp-confirm — check an emailed code; answers the bare value true (public). */
export const POST = route.public(async (req) => {
  const b = await jsonObject(req);
  await auth.confirmOtp(
    text(b, 'userId'),
    text(b, 'useInttId'),
    text(b, 'otpCode')
  );
  return NextResponse.json(true);
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
