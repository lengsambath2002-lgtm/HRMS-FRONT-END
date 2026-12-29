import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { chart } from '@/lib/server/org/org-unit-service';
import { boolParam } from '@/lib/server/org/common';

/** GET /api/admin/org/chart?withMembers=false: nested units with heads. */
export const GET = route(async (req, { user }) =>
  ok(
    await chart(
      user,
      boolParam(
        req.nextUrl.searchParams.get('withMembers'),
        false,
        'withMembers'
      )
    ),
    'OK'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
