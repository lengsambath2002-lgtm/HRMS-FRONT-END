import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { myProfile } from '@/lib/server/employee/profile-service';

/** ProfileController: GET /v1/me/profile — my profile, which details I can change, and my change requests. */
export const GET = route(async (_req, { user }) =>
  ok(await myProfile(user), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
