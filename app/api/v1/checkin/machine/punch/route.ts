import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import {
  importMachineBatch,
  punchMachine
} from '@/lib/server/checkin/check-in-service';
import { asObject } from '@/lib/server/attendance/util';

/**
 * CheckInController POST /v1/checkin/machine/punch (permitAll; authenticated by the X-Machine-Key header,
 * checked against attendance_machine.key_hash).
 *  - { employeeId, time?, type? IN|OUT|AUTO }: one punch, as machines send it (Spring behaviour).
 *  - { punches: [{ employeeId, time }] }: a batch read from a ZKTeco terminal by the office agent
 *    (scripts/zk-agent), imported like Spring's server-side sync (duplicates skipped, time order kept).
 */
export const POST = route.public(async (req) => {
  const key = req.headers.get('x-machine-key');
  const body = asObject(await readJson(req));
  if (Array.isArray(body.punches))
    return ok(await importMachineBatch(key, body), 'Imported.');
  return ok(await punchMachine(key, body), 'Recorded.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
