import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import {
  saveDelegation,
  deleteDelegation
} from '@/lib/server/core/approval-workflow-service';
import { idParam } from '@/lib/server/org/common';

export const PUT = route(async (req, { user, params }) =>
  ok(
    await saveDelegation(user, idParam(params.id), await readJson(req)),
    'Delegation saved.'
  )
);

export const DELETE = route(async (_req, { user, params }) => {
  await deleteDelegation(user, idParam(params.id));
  return ok(null, 'Delegation deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
