import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { all } from '@/lib/server/requests/forms';

/** GET /v1/request-forms/all: every form, also inactive ones (settings.manage). */
export const GET = route(async (_req, { user }) => ok(await all(user), 'OK'));

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
