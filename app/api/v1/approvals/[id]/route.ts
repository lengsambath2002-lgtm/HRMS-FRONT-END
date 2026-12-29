import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { detail, hrDelete, hrEdit } from '@/lib/server/requests/engine';
import { idParam } from '@/lib/server/requests/http';

/** GET /v1/approvals/{id}: same as GET /v1/requests/{id}. */
export const GET = route(async (_req, { user, params }) =>
  ok(await detail(user, idParam(params)), 'OK')
);

/** PUT /v1/approvals/{id} (HR admins) {values, reason}: edit a request (re-validated; EDITED event). */
export const PUT = route(async (req, { user, params }) =>
  ok(await hrEdit(user, idParam(params), await readJson(req)), 'OK')
);

/** DELETE /v1/approvals/{id} (HR admins): delete a request with its steps and history (old /admin/*-requests/{id}). */
export const DELETE = route(async (_req, { user, params }) =>
  ok(null, await hrDelete(user, idParam(params)))
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
