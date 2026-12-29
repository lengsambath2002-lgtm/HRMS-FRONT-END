import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { saveLevel, deleteLevel } from '@/lib/server/org/job-catalog-service';
import { idParam } from '@/lib/server/org/common';

export const PUT = route(async (req, { user, params }) =>
  ok(
    await saveLevel(user, idParam(params.id), await readJson(req)),
    'Job level updated.'
  )
);

export const DELETE = route(async (_req, { user, params }) => {
  await deleteLevel(user, idParam(params.id));
  return ok(null, 'Job level deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
