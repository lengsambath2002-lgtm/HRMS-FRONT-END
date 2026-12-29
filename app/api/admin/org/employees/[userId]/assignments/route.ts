import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { history, change } from '@/lib/server/org/assignment-service';
import { requireSees } from '@/lib/server/core/org-scope';
import { idParam } from '@/lib/server/org/common';

/** GET /api/admin/org/employees/{userId}/assignments: current assignments and history. */
export const GET = route(async (_req, { user, params }) => {
  const userId = idParam(params.userId, 'userId');
  await requireSees(user, userId);
  return ok(await history(user, userId), 'OK');
});

/** POST /api/admin/org/employees/{userId}/assignments: transfer / promote / change. */
export const POST = route(async (req, { user, params }) => {
  const userId = idParam(params.userId, 'userId');
  await requireSees(user, userId);
  return ok(
    await change(user, userId, await readJson(req)),
    'Assignment saved.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
