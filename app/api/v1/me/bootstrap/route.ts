import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { bootstrap } from '@/lib/server/summary/me-overview-service';
import { dateParam } from '@/lib/server/employee/params';

/**
 * MeOverviewController: GET /v1/me/bootstrap — {session, user, access, branding, approvers, checkinToday, badges},
 * each the payload of its own endpoint (null when that part fails).
 */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  const ranges = {
    leaveStart: dateParam(sp, 'leaveStartDate'),
    leaveEnd: dateParam(sp, 'leaveEndDate'),
    overtimeStart: dateParam(sp, 'overtimeStartDate'),
    overtimeEnd: dateParam(sp, 'overtimeEndDate')
  };
  const header = req.headers.get('authorization');
  const token =
    header != null && header.startsWith('Bearer ') ? header.substring(7) : null;
  return ok(await bootstrap(user, token, ranges), 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
