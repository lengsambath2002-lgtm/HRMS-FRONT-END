import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { decide } from '@/lib/server/employee/profile-service';
import { longVar } from '@/lib/server/employee/params';

/** ProfileController: POST /admin/profile-changes/{id}/reject — body {note} required (a reason). */
export const POST = route(async (req, { user, params }) => {
  const id = longVar(params, 'id');
  const body = await readJson<{ note?: unknown } | null>(req);
  const note = body == null || body.note == null ? null : String(body.note);
  return ok(await decide(user, id, false, note), 'Rejected.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
