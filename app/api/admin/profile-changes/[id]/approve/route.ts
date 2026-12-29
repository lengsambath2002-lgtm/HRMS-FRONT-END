import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { decide } from '@/lib/server/employee/profile-service';
import { longVar, optionalJson } from '@/lib/server/employee/params';

/** ProfileController: POST /admin/profile-changes/{id}/approve — body {note} optional; the new value is applied. */
export const POST = route(async (req, { user, params }) => {
  const id = longVar(params, 'id');
  const body = await optionalJson<{ note?: unknown }>(req);
  const note = body == null || body.note == null ? null : String(body.note);
  return ok(await decide(user, id, true, note), 'Approved.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
