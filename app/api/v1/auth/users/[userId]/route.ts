import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as admin from '@/lib/server/account/account-admin-service';
import { optionalParam, pathParam } from '@/lib/server/account/route-helpers';

/** GET /api/v1/auth/users/{userId}?useInttId — account detail (masked email unless the caller is HR). */
export const GET = route(async (req, { user, params }) =>
  ok(
    await admin.accountDetail(
      user,
      pathParam(params, 'userId'),
      optionalParam(req, 'useInttId')
    ),
    'OK'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
