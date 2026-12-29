import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import {
  delegations,
  saveDelegation
} from '@/lib/server/core/approval-workflow-service';

export const GET = route(async (_req, { user }) =>
  ok(await delegations(user), 'OK')
);

/** POST: delegatorId (default me), delegateId, startDate, endDate, requestType, reason. */
export const POST = route(async (req, { user }) =>
  ok(await saveDelegation(user, null, await readJson(req)), 'Delegation saved.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
