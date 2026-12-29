import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import {
  save,
  deleteWorkflow
} from '@/lib/server/core/approval-workflow-service';
import { idParam } from '@/lib/server/org/common';

export const PUT = route(async (req, { user, params }) =>
  ok(
    await save(user, idParam(params.id), await readJson(req)),
    'Workflow saved.'
  )
);

export const DELETE = route(async (_req, { user, params }) => {
  await deleteWorkflow(user, idParam(params.id));
  return ok(null, 'Workflow deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
