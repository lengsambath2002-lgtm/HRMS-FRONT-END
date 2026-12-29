import { route } from '@/lib/server/route';
import { envelope } from '@/lib/server/http';
import { getAllNotificationsForUser } from '@/lib/server/core/notification-service';
import { intParamOr } from '@/lib/server/calendar/util';

/** GET /api/notification/getAllNotification?page=0&size=10&sortDirection=DESC */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  return envelope(
    await getAllNotificationsForUser(
      user,
      intParamOr(sp, 'page', 0),
      intParamOr(sp, 'size', 10),
      sp.get('sortDirection') ?? 'DESC'
    )
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
