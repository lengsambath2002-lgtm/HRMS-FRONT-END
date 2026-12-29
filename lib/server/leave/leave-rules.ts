import 'server-only';
import { sql, type Db } from '../db';
import { badRequest, serverError } from '../http';
import { num } from '../core/company-rule-service';
import { leaveStatusOf } from './leave-balance-service';
import { LEAVE_WAITING_STATUSES, usedDaysByType } from './leave-query-service';
import { days as daysText, requestable } from './leave-balance-check';

/**
 * Port of leave/service/LeaveRules: weekends, holidays, workday fractions, overlapping requests and
 * "enough days left". Dates are "yyyy-MM-dd" strings; shifts are WorkShift ordinals (0 MORNING, 1 EVENING).
 */

export const MORNING = 0;
export const EVENING = 1;

/** Leave types an HR admin verifies after the last manager approved (Spring kept them PENDING for HR). */
export const HR_VERIFIED_LEAVE_TYPES = new Set([
  'SICK_LEAVE',
  'SPECIAL_LEAVE',
  'MATERNITY_LEAVE'
]);
export const isHrVerifiedLeaveType = (leaveTypeId: string | null | undefined) =>
  leaveTypeId != null && HR_VERIFIED_LEAVE_TYPES.has(leaveTypeId);

/** LeaveRules.days: 3 → "3", 2.5 → "2.5". */
export function ruleDays(d: number): string {
  return String(d);
}

/** Public holidays of one company ("yyyy-MM-dd" strings; holidays are per company). */
export async function loadHolidayDates(
  orgId: string | null,
  db: Db = sql
): Promise<Set<string>> {
  if (!orgId) return new Set();
  const rows =
    await db`select date from public_holidays where org_id = ${orgId} order by date asc`;
  return new Set(rows.map((r) => r.date as string).filter((d) => d != null));
}

/** "yyyy-MM-dd" → UTC midnight Date (calendar arithmetic only). */
const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const fmt = (d: Date) => d.toISOString().slice(0, 10);
const plusDays = (s: string, n: number) => {
  const d = toDate(s);
  d.setUTCDate(d.getUTCDate() + n);
  return fmt(d);
};

export function isWeekend(date: string): boolean {
  const dow = toDate(date).getUTCDay();
  return dow === 0 || dow === 6;
}

const isHoliday = (date: string, holidays: Set<string>) => holidays.has(date);

/** 500 "<label> cannot be on a weekend" / "... on a holiday" (Spring threw InternalServerErrorException). */
export function validateNotWeekendOrHoliday(
  date: string,
  label: string,
  holidays: Set<string>
): void {
  if (isWeekend(date)) throw serverError(label + ' cannot be on a weekend');
  if (isHoliday(date, holidays))
    throw serverError(label + ' cannot be on a holiday');
}

/**
 * Working days a request takes (LeaveRules.calculateWorkdayFraction). Same day: half a day when both shifts are the
 * same, else a whole day. Several days: the first day counts 1 from the morning or 0.5 from the afternoon, the last
 * day 1 until the evening or 0.5 until noon, days between 1 each; weekends and company holidays count 0.
 */
export function calculateWorkdayFraction(
  startDate: string,
  endDate: string,
  startShift: number,
  endShift: number,
  holidays: Set<string>
): number {
  if (startDate > endDate)
    throw badRequest('The start date should not be after the end date');
  const working = (d: string) => !isWeekend(d) && !isHoliday(d, holidays);
  let total = 0;
  if (startDate === endDate) {
    if (working(startDate)) total += startShift === endShift ? 0.5 : 1.0;
  } else {
    if (working(startDate)) total += startShift === MORNING ? 1.0 : 0.5;
    if (working(endDate)) total += endShift === EVENING ? 1.0 : 0.5;
    for (let d = plusDays(startDate, 1); d < endDate; d = plusDays(d, 1)) {
      if (working(d)) total += 1.0;
    }
  }
  return total;
}

/**
 * Whether the employee has another request (pending, in approval or approved) overlapping the dates with a matching
 * shift (Spring: start_shift = :startShift OR end_shift = :endShift). `excludeId`: the request being edited.
 */
export async function hasOverlappingLeave(
  userId: number,
  startDate: string,
  endDate: string,
  startShift: number,
  endShift: number,
  excludeId?: number | null,
  db: Db = sql
): Promise<boolean> {
  const [r] = await db`
    select exists (
      select 1 from form_request r
      where r.user_id = ${userId} and r.form_kind = 'LEAVE' and r.status in ('PENDING', 'IN_APPROVAL', 'APPROVED')
        and r.start_date <= ${endDate}::date and r.end_date >= ${startDate}::date
        and (r.start_shift = ${startShift} or r.end_shift = ${endShift})
        ${excludeId != null ? db`and r.id <> ${excludeId}` : db``}
    ) as hit`;
  return !!r.hit;
}

/**
 * LeaveRules.checkEnoughDays: 400 when the employee asks for more days than they can still request. Starts from the
 * available days of the leave screen (approved leave and attendance deduction taken off), requests waiting for
 * approval hold their days, plus the company's advance days. `excludeId`: the request being edited.
 */
export async function checkEnoughDays(
  employee: { id: number; loginId: string; organizationId: string | null },
  leaveType: { id: string; name: string },
  year: number,
  requested: number,
  excludeId?: number | null,
  db: Db = sql
): Promise<void> {
  const orgId = employee.organizationId;
  const status = await leaveStatusOf(orgId, employee, year, { excludeId, db });
  const available: Record<string, number> = {};
  for (const [k, v] of Object.entries(status)) {
    if (k.endsWith('_available') && typeof v === 'number')
      available[k.slice(0, -'_available'.length)] = v;
  }
  const waiting: Record<string, number> = {};
  for (const [k, v] of Object.entries(
    await usedDaysByType(
      employee.id,
      year,
      LEAVE_WAITING_STATUSES,
      excludeId,
      db
    )
  )) {
    waiting[k.toLowerCase()] = (waiting[k.toLowerCase()] ?? 0) + v;
  }
  const advance = await num(orgId, 'leave', 'advanceDays', db);
  const left = requestable(
    leaveType.id.toLowerCase(),
    available,
    waiting,
    advance
  );
  if (requested > left + 1e-9) {
    const held = Object.values(waiting).reduce((a, b) => a + b, 0);
    throw badRequest(
      `Not enough ${leaveType.name}: you asked for ${daysText(
        requested
      )} day(s) but can request ` +
        `${daysText(Math.max(0, left))}${
          held > 0
            ? ' (requests waiting for approval hold ' + daysText(held) + ')'
            : ''
        }. ` +
        'Choose fewer days or another leave type.'
    );
  }
}
