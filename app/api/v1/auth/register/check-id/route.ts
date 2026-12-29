import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as signup from '@/lib/server/account/signup-service';
import {
  optionalParam,
  requiredParam
} from '@/lib/server/account/route-helpers';

/** GET /api/v1/auth/register/check-id?id&companyCode — is this ID free? (public) */
export const GET = route.public(async (req) =>
  ok(
    await signup.checkSignupId(
      requiredParam(req, 'id'),
      optionalParam(req, 'companyCode')
    ),
    'OK'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
