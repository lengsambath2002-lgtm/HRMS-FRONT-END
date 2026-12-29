import { route } from '@/lib/server/route';
import { notFound, ok } from '@/lib/server/http';
import { nowLocal } from '@/lib/server/time';
import { requirePermission } from '@/lib/server/core/role-service';
import { runAt } from '@/lib/server/calendar/attendance-reminders';

/**
 * POST /api/v1/rules/attendance/reminders/run: send due check-in / check-out reminders now (attendance.policy).
 * Lives under [area] because Next.js cannot have both /v1/rules/[area] and a static /v1/rules/attendance
 * folder serving PUT /v1/rules/attendance; any other area is the 404 Spring gave for an unknown path.
 */
export const POST = route(async (_req, { user, params }) => {
  const area = Array.isArray(params.area) ? params.area[0] : params.area;
  if (area !== 'attendance') throw notFound('Not found.');
  const me = await requirePermission(user, 'attendance.policy');
  const sent = await runAt(
    nowLocal().substring(0, 19),
    me.organizationId == null ? '-' : me.organizationId
  );
  return ok({ sent }, `${sent} reminder(s) sent.`);
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
