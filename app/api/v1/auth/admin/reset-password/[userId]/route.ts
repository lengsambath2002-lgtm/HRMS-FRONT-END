import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as admin from '@/lib/server/account/account-admin-service';
import { pathParam } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/admin/reset-password/{userId} — [HR] issue a temporary password (also unlocks). */
export const POST = route(async (_req, { user, params }) =>
  ok(
    await admin.adminResetPassword(user, pathParam(params, 'userId')),
    'Temporary password issued.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
