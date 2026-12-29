import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { withdraw } from '@/lib/server/employee/profile-service';
import { longVar } from '@/lib/server/employee/params';

/** ProfileController: POST /v1/me/profile/changes/{id}/withdraw — while HR has not decided. */
export const POST = route(async (_req, { user, params }) =>
  ok(await withdraw(user, longVar(params, 'id')), 'Withdrawn.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
