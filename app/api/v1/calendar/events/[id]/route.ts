import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { deleteEvent, update } from '@/lib/server/calendar/calendar-service';
import { readObject } from '@/lib/server/calendar/body';
import { idParam } from '@/lib/server/calendar/util';

/** PUT /api/v1/calendar/events/{id}: change an event (organiser or HR). */
export const PUT = route(async (req, { user, params }) => {
  const id = idParam(params.id, 'id');
  return ok(await update(user, id, await readObject(req)), 'Saved.');
});

/** DELETE /api/v1/calendar/events/{id}: delete an event (organiser or HR). */
export const DELETE = route(async (_req, { user, params }) => {
  await deleteEvent(user, idParam(params.id, 'id'));
  return ok(null, 'Deleted.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
