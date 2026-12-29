import { route } from '@/lib/server/route';
import { badRequest, ok } from '@/lib/server/http';
import { requestChanges } from '@/lib/server/employee/profile-service';
import { jsonObject } from '@/lib/server/employee/params';

/** ProfileController: POST /v1/me/profile/changes — {"fields": {"fullName": "..."}, "note": "why"}. */
export const POST = route(async (req, { user }) => {
  const body = await jsonObject(req);
  const fields = body.fields;
  if (fields != null && (typeof fields !== 'object' || Array.isArray(fields))) {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
  const note = body.note == null ? null : String(body.note);
  return ok(
    await requestChanges(
      user,
      (fields ?? null) as Record<string, unknown> | null,
      note
    ),
    'Sent to HR.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
