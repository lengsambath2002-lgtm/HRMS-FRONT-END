import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { positions, savePosition } from '@/lib/server/org/job-catalog-service';
import { numParam } from '@/lib/server/org/common';

/** GET /api/admin/org/positions?unitId=: positions with holders and vacancies. */
export const GET = route(async (req, { user }) =>
  ok(
    await positions(
      user,
      numParam(req.nextUrl.searchParams.get('unitId'), 'unitId')
    ),
    'OK'
  )
);

export const POST = route(async (req, { user }) =>
  ok(await savePosition(user, null, await readJson(req)), 'Position added.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
