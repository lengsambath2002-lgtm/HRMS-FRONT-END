import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import {
  savePosition,
  deletePosition
} from '@/lib/server/org/job-catalog-service';
import { idParam } from '@/lib/server/org/common';

export const PUT = route(async (req, { user, params }) =>
  ok(
    await savePosition(user, idParam(params.id), await readJson(req)),
    'Position updated.'
  )
);

export const DELETE = route(async (_req, { user, params }) => {
  await deletePosition(user, idParam(params.id));
  return ok(null, 'Position deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
