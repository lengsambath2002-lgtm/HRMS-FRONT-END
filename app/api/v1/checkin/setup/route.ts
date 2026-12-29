import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { overview } from '@/lib/server/checkin/check-in-service';

/** CheckInController GET /v1/checkin/setup: allowed methods, locations and machines. */
export const GET = route(async (_req, { user }) =>
  ok(await overview(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
