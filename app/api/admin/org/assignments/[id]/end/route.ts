import { route } from '@/lib/server/route';
import { ok, badRequest } from '@/lib/server/http';
import { end } from '@/lib/server/org/assignment-service';
import { idParam } from '@/lib/server/org/common';

/** PUT /api/admin/org/assignments/{id}/end: endDate (default today); the body is optional. */
export const PUT = route(async (req, { user, params }) => {
  const id = idParam(params.id);
  const raw = await req.text();
  let body: Record<string, unknown> | null = null;
  if (raw.trim() !== '') {
    try {
      body = JSON.parse(raw);
    } catch {
      throw badRequest(
        'The request could not be read. Check the data you sent.'
      );
    }
  }
  return ok(
    await end(user, id, body == null ? null : body.endDate),
    'Assignment ended.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
