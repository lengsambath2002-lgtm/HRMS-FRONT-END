import { route } from '@/lib/server/route';
import { envelope } from '@/lib/server/http';
import { readNotificationById } from '@/lib/server/core/notification-service';
import { idParam } from '@/lib/server/calendar/util';

/** PUT /api/notification/readNotification/{notificationId} */
export const PUT = route(async (_req, { user, params }) =>
  envelope(
    await readNotificationById(
      user,
      idParam(params.notificationId, 'notificationId')
    )
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
