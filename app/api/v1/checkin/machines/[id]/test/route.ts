import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { testMachine } from '@/lib/server/checkin/check-in-service';
import { pathId } from '@/lib/server/attendance/util';

/**
 * CheckInController POST /v1/checkin/machines/{id}/test. The address is checked as in Spring, but the cloud
 * server cannot open a connection to the office network: { reachable: false, message, machine } explains that
 * the office agent (scripts/zk-agent) reads the terminal; machine.lastSeenAt is its last successful read.
 */
export const POST = route(async (_req, { user, params }) =>
  ok(await testMachine(user, pathId(params, 'id')), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
