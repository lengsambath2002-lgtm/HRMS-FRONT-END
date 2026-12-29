import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { punchMobile } from '@/lib/server/checkin/check-in-service';
import { asObject, num } from '@/lib/server/attendance/util';

/** CheckInController POST /v1/checkin/mobile { lat, lng, accuracy, device } */
export const POST = route(async (req, { user }) => {
  const body = asObject(await readJson(req));
  const device = body.device == null ? null : String(body.device);
  return ok(
    await punchMobile(
      user,
      num(body.lat),
      num(body.lng),
      num(body.accuracy),
      device
    ),
    'Recorded.'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
