import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { calendar } from '@/lib/server/requests/engine';

/** GET /v1/requests/calendar ?from&to&scope=team|company&includePending: leave requests for calendars. */
export const GET = route(async (req, { user }) => {
  const q = req.nextUrl.searchParams;
  return ok(
    await calendar(user, {
      from: q.get('from'),
      to: q.get('to'),
      scope: q.get('scope'),
      includePending: q.get('includePending')
    }),
    'OK'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
