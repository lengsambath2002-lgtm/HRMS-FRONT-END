import { errorMessage } from '@/features/employees/api/management';
/**
 * Shared date range validation and formatting for date range pickers.
 * - Any year input is allowed (1000-9999); API is called and empty/error is shown by the API.
 * - No client-side year range restriction or toast.
 */

/** Reasonable 4-digit year (avoids calling API while user is still typing e.g. "2" or "25"). */
function isReasonableYear(year: number): boolean {
  return Number.isInteger(year) && year >= 1000 && year <= 9999;
}

/** Used by HRAnnouncements filter only; accepts any 4-digit year. */
export function isAllowedYear(year: number): boolean {
  return isReasonableYear(year);
}

/**
 * Safely get year from a DateValue-like object (e.g. @internationalized/date).
 */
export function getYearFromDateValue(
  dv: { year?: number } | null | undefined
): number | null {
  if (dv == null || typeof (dv as any)?.year !== 'number') return null;
  const y = (dv as { year: number }).year;
  return Number.isInteger(y) ? y : null;
}

/** True when both start and end have a 4-digit year (user finished entering, not mid-typing). */
export function isCompleteDateRange(
  range:
    | {
        start?: { year?: number; month?: number; day?: number } | null;
        end?: { year?: number; month?: number; day?: number } | null;
      }
    | null
    | undefined
): boolean {
  if (range == null) return false;
  const y1 = getYearFromDateValue(range.start);
  const y2 = getYearFromDateValue(range.end);
  if (y1 == null || y2 == null) return false;
  return y1 >= 1000 && y1 <= 9999 && y2 >= 1000 && y2 <= 9999;
}

/**
 * True when both start and end exist and have a 4-digit year (ready to call API).
 * No year range restriction - any year (e.g. 2027, 1990) triggers API. Empty data = show empty; error = show API error.
 */
export function isValidDateRangeForApiCall(
  range:
    | {
        start?: { year?: number; month?: number; day?: number } | null;
        end?: { year?: number; month?: number; day?: number } | null;
      }
    | null
    | undefined
): boolean {
  if (range == null) return false;
  const start = range.start;
  const end = range.end;
  if (!start || !end) return false;
  const y1 = getYearFromDateValue(start);
  const y2 = getYearFromDateValue(end);
  if (y1 == null || y2 == null) return false;
  return isReasonableYear(y1) && isReasonableYear(y2);
}

/**
 * Check if range has both start/end with 4-digit years and start <= end (for refresh etc.).
 */
export function isValidDateRange(
  range:
    | {
        start?: { year?: number; month?: number; day?: number } | null;
        end?: { year?: number; month?: number; day?: number } | null;
      }
    | null
    | undefined
): boolean {
  if (range == null) return false;
  if (!isValidDateRangeForApiCall(range)) return false;
  const start = range.start!;
  const end = range.end!;
  const cmp = compareDateParts(start, end);
  return cmp <= 0;
}

function compareDateParts(
  a: { year?: number; month?: number; day?: number },
  b: { year?: number; month?: number; day?: number }
): number {
  if (a.year !== b.year) return (a.year ?? 0) - (b.year ?? 0);
  if (a.month !== b.month) return (a.month ?? 0) - (b.month ?? 0);
  return (a.day ?? 0) - (b.day ?? 0);
}

/**
 * Extract user-facing message from an API/axios error (for toast).
 */
export function getApiErrorMessage(
  error: any,
  fallback = 'Something went wrong'
): string {
  // The server's explanation when there is one; never a JavaScript error's text
  // (e.g. "Cannot read properties of undefined"), which means nothing to users.
  return errorMessage(error, fallback);
}

/**
 * Format DateValue to YYYY-MM-DD. Safe for valid DateValue only.
 */
export function formatDateValueToYYYYMMDD(dv: {
  year: number;
  month: number;
  day: number;
}): string {
  const year = dv.year;
  const month = String(dv.month).padStart(2, '0');
  const day = String(dv.day).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
