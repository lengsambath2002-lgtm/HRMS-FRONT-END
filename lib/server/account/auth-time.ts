import 'server-only';
import { nowLocal } from '../time';

/**
 * LocalDateTime arithmetic on the "2026-12-28T09:30:15.123" strings the database and nowLocal() use
 * (wall-clock time in APP_TIME_ZONE, no zone attached). Values are compared as if they were UTC, which is
 * exact because both sides are in the same zone.
 */
const RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?/;

export function localMs(s: string): number {
  const m = RE.exec(s);
  if (!m) return NaN;
  const ms = m[7] ? Number(m[7].substring(0, 3).padEnd(3, '0')) : 0;
  return Date.UTC(
    +m[1],
    +m[2] - 1,
    +m[3],
    +(m[4] ?? 0),
    +(m[5] ?? 0),
    +(m[6] ?? 0),
    ms
  );
}

export const nowMs = (): number => localMs(nowLocal());

/** Back to "2026-12-28T09:30:15.123". */
export const fmtLocal = (ms: number): string =>
  new Date(ms).toISOString().substring(0, 23);

export const plusMinutes = (minutes: number): string =>
  fmtLocal(nowMs() + minutes * 60_000);

/** True when the time is set and later than now (Java `t != null && t.isAfter(now)`). */
export const isAfterNow = (s: string | null | undefined): boolean =>
  s != null && localMs(s) > nowMs();

/** True when the time is earlier than now (Java `t.isBefore(now)`). */
export const isBeforeNow = (s: string): boolean => localMs(s) < nowMs();

/** "2026-12-28" plus days. */
export function plusDaysDate(date: string, days: number): string {
  return fmtLocal(localMs(date) + days * 86_400_000).substring(0, 10);
}
