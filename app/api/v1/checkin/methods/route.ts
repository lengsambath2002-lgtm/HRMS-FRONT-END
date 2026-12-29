import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { setMethods } from '@/lib/server/checkin/check-in-service';
import { asObject } from '@/lib/server/attendance/util';

/** CheckInController PUT /v1/checkin/methods { methods: [MOBILE, QR, MACHINE] } */
export const PUT = route(async (req, { user }) => {
  const m = asObject(await readJson(req)).methods;
  const list = Array.isArray(m) ? m.map((x) => String(x)) : [];
  return ok(await setMethods(user, list), 'Saved.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
