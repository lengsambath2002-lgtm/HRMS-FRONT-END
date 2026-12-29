import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as authenticator from '@/lib/server/account/authenticator-service';

/** GET /api/v1/auth/totp — whether my authenticator app is on (platform admins). */
export const GET = route(async (_req, { user }) =>
  ok(await authenticator.status(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
