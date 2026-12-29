import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as approval from '@/lib/server/platform/signup-approval-service';
import { jsonObject } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/approve-request — [HR] approve a sign-up request: employee record + temporary password. */
export const POST = route(async (req, { user }) =>
  ok(
    await approval.approve(
      user,
      (await jsonObject(req)) as approval.KosignUserBody
    ),
    'User approved.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
