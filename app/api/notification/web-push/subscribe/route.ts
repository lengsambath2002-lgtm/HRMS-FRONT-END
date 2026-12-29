import { route } from '@/lib/server/route';
import { envelope } from '@/lib/server/http';
import { registerWebPushSubscription } from '@/lib/server/core/notification-service';
import type { WebPushSubscriptionRequest } from '@/lib/server/core/web-push-service';
import { readObject } from '@/lib/server/calendar/body';

/** POST /api/notification/web-push/subscribe */
export const POST = route(async (req, { user }) => {
  const body = (await readObject(req)) as unknown as WebPushSubscriptionRequest;
  return envelope(await registerWebPushSubscription(user, body));
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
