import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { list, save } from '@/lib/server/core/approval-workflow-service';

export const GET = route(async (_req, { user }) => ok(await list(user), 'OK'));

/** POST: name, requestType, unitId (null = company default), active, steps:[{approverType, approverUserId, unitType}]. */
export const POST = route(async (req, { user }) =>
  ok(await save(user, null, await readJson(req)), 'Workflow saved.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
