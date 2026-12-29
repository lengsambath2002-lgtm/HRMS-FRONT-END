import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as auth from '@/lib/server/account/local-auth-service';
import { jsonObject, text } from '@/lib/server/account/route-helpers';

/** PUT /api/v1/auth/new-password — change my own password after a verified code (body userId/useInttId ignored). */
export const PUT = route(async (req, { user }) => {
  const b = await jsonObject(req);
  await auth.changeOwnPassword(user, text(b, 'newPassword'));
  return ok(null, 'Password updated successfully.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
