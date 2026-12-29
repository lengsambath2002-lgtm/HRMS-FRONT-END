import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { updateContact } from '@/lib/server/employee/profile-service';
import { jsonObject } from '@/lib/server/employee/params';

/** ProfileController: PATCH /v1/me/profile/contact — phone, address, emergency contact, photo. */
export const PATCH = route(async (req, { user }) =>
  ok(await updateContact(user, await jsonObject(req)), 'Saved.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
