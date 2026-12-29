import { NextResponse } from 'next/server';
import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as admin from '@/lib/server/account/account-admin-service';
import { optionalParam, pathParam } from '@/lib/server/account/route-helpers';

/** GET /api/v1/empl/account/{userId}?useInttId — bare boolean: can this ID sign in? */
export const GET = route(async (req, { user, params }) =>
  NextResponse.json(
    await admin.isActiveAccount(
      user,
      pathParam(params, 'userId'),
      optionalParam(req, 'useInttId')
    )
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
