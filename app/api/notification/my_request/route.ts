import { route } from '@/lib/server/route';
import { envelope } from '@/lib/server/http';
import { getNotificationMyRequest } from '@/lib/server/core/notification-service';
import { intParamOr } from '@/lib/server/calendar/util';

/**
 * GET /api/notification/my_request?page=0&size=10&sortDirection=DESC: decisions on my requests (leave /
 * overtime notifications carry the form_request id in requestId). sortDirection unused, as in Java.
 */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  return envelope(
    await getNotificationMyRequest(
      user,
      intParamOr(sp, 'page', 0),
      intParamOr(sp, 'size', 10)
    )
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
