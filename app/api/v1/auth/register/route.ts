import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as signup from '@/lib/server/account/signup-service';
import { jsonObject } from '@/lib/server/account/route-helpers';

/** POST /api/v1/auth/register — employee sign-up request (public; HR approves it). */
export const POST = route.public(async (req) =>
  ok(
    await signup.register(await jsonObject(req)),
    'Your request has been sent to HR for approval.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
