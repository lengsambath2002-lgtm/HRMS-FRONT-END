import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { saveGrade, deleteGrade } from '@/lib/server/org/job-catalog-service';
import { idParam } from '@/lib/server/org/common';

export const PUT = route(async (req, { user, params }) =>
  ok(
    await saveGrade(user, idParam(params.id), await readJson(req)),
    'Career grade updated.'
  )
);

export const DELETE = route(async (_req, { user, params }) => {
  await deleteGrade(user, idParam(params.id));
  return ok(null, 'Career grade deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
