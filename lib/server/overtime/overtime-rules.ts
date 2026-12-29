import 'server-only';
import { sql, type Db } from '../db';
import { ApiError, badRequest } from '../http';
import { todayLocal } from '../time';
import { num } from '../core/company-rule-service';
import {
  findByUserAndYearAndMonth,
  firstDayOf,
  lastDayOf
} from './overtime-balance-service';

/**
 * Port of overtime/service/OvertimeRules: calendar and company-rule checks for overtime (weekends, holidays,
 * minimum length, weekday cap, balance period). Messages are the Java ones.
 */

export type OverTimeType = 'WEEK_DAY' | 'WEEKEND' | 'HOLIDAY';
export const OVERTIME_TYPES: OverTimeType[] = [
  'WEEK_DAY',
  'WEEKEND',
  'HOLIDAY'
];

/** Cambodian Labour Law: a working day, overtime included, may not exceed 10 hours. */
export const LEGAL_MAX_DAY_HOURS = 10;

/** ISO day of week of a yyyy-MM-dd date: 1 = Monday … 7 = Sunday. */
export function dayOfWeek(date: string): number {
  const d = new Date(`${date}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

/** Saturday or Sunday. */
export const isWeekend = (date: string) => dayOfWeek(date) >= 6;

/** Public holidays of one company (dates as stored, "yyyy-MM-dd"). */
export async function loadHolidayDates(
  orgId: string | null,
  db: Db = sql
): Promise<Set<string>> {
  if (orgId == null) return new Set();
  const rows =
    await db`select date from public_holidays where org_id = ${orgId} and date is not null`;
  return new Set(rows.map((r) => String(r.date)));
}

/** Public holidays of one company with their names, by date (first one per date, by date then id). */
export async function loadHolidays(
  orgId: string | null,
  db: Db = sql
): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  if (orgId == null) return m;
  const rows = await db`
    select date, name from public_holidays where org_id = ${orgId} and date is not null order by date asc, id asc`;
  for (const r of rows)
    if (!m.has(String(r.date))) m.set(String(r.date), r.name ?? '');
  return m;
}

export const isHoliday = (date: string, holidayDates: Set<string>) =>
  holidayDates.has(date);

/** The type the date calls for when the sender did not choose one: holiday, else weekend, else weekday. */
export function deriveOvertimeType(
  date: string,
  holidayDates: Set<string>
): OverTimeType {
  if (isHoliday(date, holidayDates)) return 'HOLIDAY';
  if (isWeekend(date)) return 'WEEKEND';
  return 'WEEK_DAY';
}

/**
 * The type must fit the date (Java: InternalServerErrorException → 500 with these messages).
 */
export function requireTypeFitsDate(
  type: OverTimeType,
  date: string,
  holidayDates: Set<string>
) {
  switch (type) {
    case 'WEEK_DAY':
      if (isWeekend(date) || isHoliday(date, holidayDates))
        throw new ApiError(
          500,
          'OvertimeType WEEK DAY only allows weekdays (not weekends or holidays).'
        );
      break;
    case 'WEEKEND':
      if (!isWeekend(date) || isHoliday(date, holidayDates))
        throw new ApiError(
          500,
          'OvertimeType WEEKEND only allows weekends (not weekdays or holidays).'
        );
      break;
    case 'HOLIDAY':
      if (!isHoliday(date, holidayDates))
        throw new ApiError(500, 'OvertimeType HOLIDAY only allows holidays.');
      break;
    default:
      throw new ApiError(500, 'Invalid OvertimeType provided.');
  }
}

/** Minutes since midnight of "HH:mm[:ss]". */
export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** Duration.between(start, end) as Java's "Xh Ym" (e.g. "1h 30m"). Times are minutes since midnight. */
export function calculateDuration(
  startMinutes: number,
  endMinutes: number
): string {
  const total = endMinutes - startMinutes;
  return `${Math.trunc(total / 60)}h ${Math.trunc(total % 60)}m`;
}

/** Java fmtHours: 40 → "40", 1.5 → "1.5". */
export function fmtHours(h: number): string {
  return String(h);
}

const javaRound = (x: number) => Math.floor(x + 0.5);

/** The company's minimum overtime length (Overtime policy). */
export async function requireMinimum(
  orgId: string | null,
  minutes: number,
  db: Db = sql
) {
  const min = await num(orgId, 'overtime', 'minHours', db);
  if (minutes < javaRound(min * 60)) {
    throw badRequest(
      `Overtime must be at least ${fmtHours(min)} hour${min === 1 ? '' : 's'}.`
    );
  }
}

/**
 * Weekday overtime: up to the normal maximum; longer only for urgent work marked "**" at the start of the reason,
 * up to the urgent maximum.
 */
export async function requireWeekdayLength(
  orgId: string | null,
  minutes: number,
  reason: string | null,
  db: Db = sql
) {
  const normal = await num(orgId, 'overtime', 'weekdayNormalMaxHours', db);
  const urgent = await num(orgId, 'overtime', 'weekdayExceptionalMaxHours', db);
  if (minutes > javaRound(urgent * 60)) {
    throw badRequest(
      `On a weekday, overtime cannot be longer than ${fmtHours(urgent)} hours.`
    );
  }
  if (
    minutes > javaRound(normal * 60) &&
    (reason == null || !reason.startsWith('**'))
  ) {
    throw badRequest(
      `Weekday overtime over ${fmtHours(
        normal
      )} hours is only for urgent work: start the reason with '**'.`
    );
  }
}

/** Refuses overtime on a day outside the period HR generated for that month. */
export async function requireInsidePeriod(
  userId: number,
  date: string | null,
  db: Db = sql
) {
  if (date == null) return;
  const y = Number(date.substring(0, 4));
  const m = Number(date.substring(5, 7));
  const b = await findByUserAndYearAndMonth(userId, y, m, db);
  if (!b) return;
  if (
    (b.validFrom != null && date < b.validFrom) ||
    (b.validUntil != null && date > b.validUntil)
  ) {
    throw badRequest(
      `Overtime on ${date} is outside the overtime period (${
        b.validFrom ?? firstDayOf(y, m)
      } to ${b.validUntil ?? lastDayOf(y, m)}).`
    );
  }
}

/** The monthly limit HR set for the date's month, if the month was started (else null). */
export async function overtimeBalanceLimit(
  userId: number,
  date: string | null,
  db: Db = sql
): Promise<number | null> {
  const d = date ?? todayLocal();
  const b = await findByUserAndYearAndMonth(
    userId,
    Number(d.substring(0, 4)),
    Number(d.substring(5, 7)),
    db
  );
  return b ? Number(b.monthlyLimitHours) : null;
}
