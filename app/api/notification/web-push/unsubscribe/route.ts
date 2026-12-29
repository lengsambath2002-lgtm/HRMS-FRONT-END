import { route } from '@/lib/server/route';
import { envelope } from '@/lib/server/http';
import { unregisterWebPushSubscription } from '@/lib/server/core/notification-service';
import { requiredParam } from '@/lib/server/calendar/util';

/** DELETE /api/notification/web-push/unsubscribe?endpoint=... */
export const DELETE = route(async (req, { user }) =>
  envelope(
    await unregisterWebPushSubscription(
      user,
      requiredParam(req.nextUrl.searchParams, 'endpoint')
    )
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
