import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as admin from '@/lib/server/account/account-admin-service';

/** GET /api/v1/auth/lock-account — [HR] locked accounts of my company. */
export const GET = route(async (_req, { user }) =>
  ok(await admin.lockedAccounts(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
