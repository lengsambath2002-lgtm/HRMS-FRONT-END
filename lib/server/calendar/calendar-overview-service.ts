import 'server-only';
import type { Principal } from '../auth';
import { list } from './calendar-service';
import { getAllCambodiaPublicHolidayBetween } from './public-holiday-service';
import { getAllLeavesInTimeframe } from './team-leave';
import { DAY_MS, ldtMs, msToDate, part } from './util';

/**
 * Port of calendar/service/CalendarOverviewService: GET /v1/calendar = the calendar page's three reads in
 * one call. Each part is the payload of its own service method (same rules); a failing part is null.
 * @param to last day shown, inclusive
 */
export async function overview(
  p: Principal,
  from: string,
  to: string,
  dvsnCd: string | null
) {
  const dvsn = dvsnCd == null ? '' : dvsnCd;
  // /v1/calendar/events took an exclusive end: the day after the last day shown
  const [events, holidays, teamLeave] = await Promise.all([
    part('events', () => list(p, from, msToDate(ldtMs(to) + DAY_MS))),
    part('holidays', () => getAllCambodiaPublicHolidayBetween(p, from, to)),
    part('teamLeave', () => getAllLeavesInTimeframe(p, from, to, dvsn))
  ]);
  return { events, holidays, teamLeave };
}
