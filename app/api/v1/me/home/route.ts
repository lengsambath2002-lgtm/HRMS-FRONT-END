import { route } from '@/lib/server/route';
import { badRequest, ok } from '@/lib/server/http';
import { home } from '@/lib/server/summary/me-overview-service';
import { dateParam, intParam } from '@/lib/server/employee/params';

/**
 * MeOverviewController: GET /v1/me/home — {summary, overtimeBalance, penalty, checkinToday, announcements,
 * teamLeave}. year (default this year); month + monthYear (overtime balance month); from/to (team leave, default
 * today); dvsn_CD; penaltyFrom/penaltyTo (default the whole year).
 */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  const year = intParam(sp, 'year');
  const month = intParam(sp, 'month');
  const monthYear = intParam(sp, 'monthYear');
  const from = dateParam(sp, 'from');
  const to = dateParam(sp, 'to');
  const dvsnCd = sp.get('dvsn_CD');
  const penaltyFrom = dateParam(sp, 'penaltyFrom');
  const penaltyTo = dateParam(sp, 'penaltyTo');
  if (month != null && (month < 1 || month > 12))
    throw badRequest('month must be 1-12');
  if (from != null && to != null && to < from)
    throw badRequest('"to" must not be before "from"');
  return ok(
    await home(user, {
      year,
      month,
      monthYear,
      teamFrom: from,
      teamTo: to,
      dvsnCd,
      penaltyFrom,
      penaltyTo
    }),
    'OK'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
