import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { docs } from '@/lib/server/requests/forms';

/** GET /v1/docs: the document types I can send (every active form, leave and overtime included). */
export const GET = route(async (_req, { user }) => ok(await docs(user), 'OK'));

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
