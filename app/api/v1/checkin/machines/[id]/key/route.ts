import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { rotateMachineKey } from '@/lib/server/checkin/check-in-service';
import { pathId } from '@/lib/server/attendance/util';

/** CheckInController POST /v1/checkin/machines/{id}/key: a new key; the old one stops working. */
export const POST = route(async (_req, { user, params }) =>
  ok(await rotateMachineKey(user, pathId(params, 'id')), 'New key issued.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
