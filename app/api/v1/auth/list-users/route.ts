import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as admin from '@/lib/server/account/account-admin-service';

/** GET /api/v1/auth/list-users — [HR] accounts and sign-up requests of my company (isUsed N = pending). */
export const GET = route(async (_req, { user }) =>
  ok(await admin.listAccounts(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
