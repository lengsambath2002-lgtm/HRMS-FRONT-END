import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as authenticator from '@/lib/server/account/authenticator-service';

/** POST /api/v1/auth/totp/setup — a new secret and otpauth link for the QR code. */
export const POST = route(async (_req, { user }) =>
  ok(
    await authenticator.setup(user),
    'Scan the QR code with your authenticator app.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
