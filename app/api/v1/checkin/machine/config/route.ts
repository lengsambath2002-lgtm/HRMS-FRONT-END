import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { machineConfig } from '@/lib/server/checkin/check-in-service';

/**
 * New (no Spring equivalent): GET /v1/checkin/machine/config, permitAll, X-Machine-Key. What the office agent
 * needs to read this terminal: address, port, the company's machine sync schedule and a pending "Sync now".
 */
export const GET = route.public(async (req) =>
  ok(await machineConfig(req.headers.get('x-machine-key')), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
