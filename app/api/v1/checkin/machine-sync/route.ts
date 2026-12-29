import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { setMachineSync } from '@/lib/server/checkin/check-in-service';
import { asObject } from '@/lib/server/attendance/util';

/** CheckInController PUT /v1/checkin/machine-sync { mode: AUTO | CUSTOM, times: ["HH:mm"], days: ["MON", ...] } */
export const PUT = route(async (req, { user }) =>
  ok(await setMachineSync(user, asObject(await readJson(req))), 'Saved.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
