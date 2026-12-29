import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { qr } from '@/lib/server/checkin/check-in-service';
import { pathId } from '@/lib/server/attendance/util';

/** CheckInController GET /v1/checkin/locations/{id}/qr: current code for the door screen (30 s). */
export const GET = route(async (_req, { user, params }) =>
  ok(await qr(user, pathId(params, 'id')), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
