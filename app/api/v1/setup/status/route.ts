import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import * as setup from '@/lib/server/account/setup-service';
import { ensureAuthBootstrap } from '@/lib/server/account/auth-account-bootstrap';

/** GET /api/v1/setup/status — whether first-run setup is still needed (public). */
export const GET = route.public(async () => {
  await ensureAuthBootstrap();
  return ok(await setup.status(), 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
