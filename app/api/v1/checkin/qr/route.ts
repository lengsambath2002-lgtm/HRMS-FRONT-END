import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { punchQr } from '@/lib/server/checkin/check-in-service';
import { asObject } from '@/lib/server/attendance/util';

/** CheckInController POST /v1/checkin/qr { token } */
export const POST = route(async (req, { user }) => {
  const t = asObject(await readJson(req)).token;
  return ok(await punchQr(user, t == null ? null : String(t)), 'Recorded.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
