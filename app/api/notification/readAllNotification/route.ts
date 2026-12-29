import { route } from '@/lib/server/route';
import { envelope } from '@/lib/server/http';
import { markAllNotificationRead } from '@/lib/server/core/notification-service';

/** PUT /api/notification/readAllNotification */
export const PUT = route(async (_req, { user }) =>
  envelope(await markAllNotificationRead(user))
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
