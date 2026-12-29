import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as admin from '@/lib/server/account/account-admin-service';
import { pathParam } from '@/lib/server/account/route-helpers';

/** DELETE /api/v1/auth/reset-lock/{userId} — [HR] unlock an account. */
export const DELETE = route(async (_req, { user, params }) => {
  await admin.resetLock(user, pathParam(params, 'userId'));
  return ok(null, 'Account unlocked.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
