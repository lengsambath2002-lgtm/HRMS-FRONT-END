import { route } from '@/lib/server/route';
import { envelope } from '@/lib/server/http';
import { getWebPushPublicKey } from '@/lib/server/core/notification-service';

/** GET /api/notification/web-push/public-key */
export const GET = route(async () => envelope(await getWebPushPublicKey()));

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
