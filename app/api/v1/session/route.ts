import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as auth from '@/lib/server/account/local-auth-service';

/** GET /api/v1/session — the current session (same token echoed back). */
export const GET = route(async (req, { user }) => {
  const header = req.headers.get('authorization');
  const token =
    header != null && header.startsWith('Bearer ') ? header.substring(7) : null;
  return ok(await auth.currentSession(user, token), 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
