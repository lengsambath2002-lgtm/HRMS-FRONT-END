import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { tree } from '@/lib/server/org/reporting-service';

/** GET /api/admin/org/reporting: top people with nested reports. */
export const GET = route(async (_req, { user }) => ok(await tree(user), 'OK'));

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
