import 'server-only';
import { badRequest } from '../http';

/** Port of common/util/DateRanges: checks for date-range query parameters. */

/** Longest range (days, both ends inclusive) a merged read accepts: one year, leap years included. */
export const MAX_DAYS = 366;

/** Days from `from` to `to` ("yyyy-MM-dd"), like ChronoUnit.DAYS.between. */
export function daysBetween(from: string, to: string): number {
  const a = Date.UTC(
    +from.slice(0, 4),
    +from.slice(5, 7) - 1,
    +from.slice(8, 10)
  );
  const b = Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10));
  return Math.round((b - a) / 86400000);
}

/**
 * Throws 400 when `to` is before `from` or the range is longer than MAX_DAYS days.
 * Does nothing when either end is null/undefined. Dates are "yyyy-MM-dd".
 */
export function requireValid(
  from: string | null | undefined,
  to: string | null | undefined,
  fromName: string,
  toName: string
): void {
  if (!from || !to) return;
  if (to < from)
    throw badRequest(`"${toName}" must not be before "${fromName}"`);
  if (daysBetween(from, to) + 1 > MAX_DAYS) {
    throw badRequest(
      `"${fromName}" to "${toName}" may span at most ${MAX_DAYS} days`
    );
  }
}
