import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { myStatus } from '@/lib/server/checkin/check-in-service';

/** CheckInController GET /v1/checkin/me: methods, locations, today's punches. */
export const GET = route(async (_req, { user }) =>
  ok(await myStatus(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
