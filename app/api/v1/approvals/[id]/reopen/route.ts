import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { reopen } from '@/lib/server/requests/engine';
import { idParam, optionalJson } from '@/lib/server/requests/http';

/** POST /v1/approvals/{id}/reopen (HR admins) {reason?}: back to PENDING with fresh approvers (REOPENED event). */
export const POST = route(async (req, { user, params }) =>
  ok(await reopen(user, idParam(params), await optionalJson(req)), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
