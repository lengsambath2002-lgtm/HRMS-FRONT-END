import { route } from '@/lib/server/route';
import { envelope } from '@/lib/server/http';
import { getNotificationsByDepartment } from '@/lib/server/core/notification-service';
import { intParamOr } from '@/lib/server/calendar/util';

/** GET /api/notification/get/notification/department?page=0&size=10&sortDirection=DESC (sortDirection unused, as in Java) */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  return envelope(
    await getNotificationsByDepartment(
      user,
      intParamOr(sp, 'page', 0),
      intParamOr(sp, 'size', 10)
    )
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
