/**
 * Port of leave/service/LeaveBalanceCheck: how many days of a leave type an employee can still request.
 *  - Starts from what the employee's leave screen shows as available (approved leave already taken off, and
 *    in "deduct" mode the days for late / missed check-ins).
 *  - Requests still waiting for approval hold their days too, so two requests cannot together exceed it.
 *  - Special leave is taken from annual leave first, then from the special leave balance, so waiting special
 *    leave holds annual days first.
 *  - The company may allow some days in advance (Settings → Leave → Policy, default 0).
 * Keys are lower-case leave type ids ("annual_leave", "special_leave", ...).
 */

type DayMap = Record<string, number>;

const get = (m: DayMap, k: string) => m[k] ?? 0;

/** Days the employee can still request for this type (lower-case id). */
export function requestable(
  type: string,
  available: DayMap,
  waiting: DayMap,
  advance: number
): number {
  const al = get(available, 'annual_leave');
  const alWaiting = get(waiting, 'annual_leave');
  const sp = get(available, 'special_leave');
  const spWaiting = get(waiting, 'special_leave');
  const alFree = al - alWaiting;
  switch (type) {
    case 'annual_leave': {
      // waiting special leave uses annual days first
      const specialFromAl = Math.max(0, Math.min(spWaiting, alFree));
      return alFree - specialFromAl + advance;
    }
    case 'special_leave':
      return Math.max(0, alFree) + sp - spWaiting + advance;
    default:
      return get(available, type) - get(waiting, type) + advance;
  }
}

/** Java's String.valueOf(double): 1.0 → "1.0", 0.5 → "0.5". */
export function javaDouble(d: number): string {
  if (Number.isInteger(d)) return d.toFixed(1);
  return String(d);
}

/** Leave-day amounts in messages: 1, 1.5, 0.25 (LeaveBalanceCheck.days). */
export function days(d: number): string {
  return d === Math.round(d)
    ? String(Math.trunc(d))
    : String(Math.round(d * 100) / 100);
}
