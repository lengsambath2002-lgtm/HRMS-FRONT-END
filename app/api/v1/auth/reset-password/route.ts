import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as auth from '@/lib/server/account/local-auth-service';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/reset-password — set a new password after a verified code or temporary password (public). */
export const POST = route.public(async (req) => {
  const b = await jsonObject(req);
  await auth.resetPassword(
    text(b, 'userId'),
    text(b, 'useInttId'),
    text(b, 'newPassword')
  );
  return ok(null, 'Your password has been reset.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
