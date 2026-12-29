import 'server-only';
import { badRequest } from '../http';

/** Small helpers shared by the calendar module (Java LocalDate / LocalDateTime semantics). */

/** Spring's message for a missing @RequestParam (GlobalException.handleExceptionInternal). */
export function requiredParam(sp: URLSearchParams, name: string): string {
  const v = sp.get(name);
  if (v == null) throw badRequest(`The ${name} is required.`);
  return v;
}

/** A @RequestParam LocalDate (ISO yyyy-MM-dd); 400 "The <name> is not valid." otherwise. */
export function isoDateParam(sp: URLSearchParams, name: string): string {
  const v = requiredParam(sp, name).trim();
  if (!isValidIsoDate(v)) throw badRequest(`The ${name} is not valid.`);
  return v;
}

/** A @PathVariable Long. */
export function idParam(
  raw: string | string[] | undefined,
  name: string
): number {
  const s = Array.isArray(raw) ? raw[0] : raw;
  if (s == null || !/^[+-]?\d+$/.test(s))
    throw badRequest(`The ${name} is not valid.`);
  return Number(s);
}

/** A @RequestParam int. */
export function intParam(sp: URLSearchParams, name: string): number {
  const v = requiredParam(sp, name).trim();
  if (!/^[+-]?\d+$/.test(v)) throw badRequest(`The ${name} is not valid.`);
  const n = Number(v);
  if (n > 2147483647 || n < -2147483648)
    throw badRequest(`The ${name} is not valid.`);
  return n;
}

/** Optional @RequestParam int with a default. */
export function intParamOr(
  sp: URLSearchParams,
  name: string,
  def: number
): number {
  return sp.get(name) == null ? def : intParam(sp, name);
}

/** LocalDate.parse strictness: yyyy-MM-dd and a real calendar day. */
export function isValidIsoDate(s: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return false;
  const y = +m[1],
    mo = +m[2],
    d = +m[3];
  if (mo < 1 || mo > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, mo, 0)).getUTCDate();
}

/** Epoch ms of a local date-time read as UTC (pure calendar arithmetic, no zones). */
export function ldtMs(s: string): number {
  const m =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?$/.exec(
      s
    );
  if (!m) return NaN;
  const ms = m[7] ? Number((m[7] + '000').substring(0, 3)) : 0;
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

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** "yyyy-MM-ddTHH:mm:ss" for the database. */
export function msToLdt(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(
    d.getUTCDate()
  )}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(
    d.getUTCSeconds()
  )}`;
}

export function msToDate(ms: number): string {
  return msToLdt(ms).substring(0, 10);
}

export const DAY_MS = 86400000;

/** LocalDateTime.toString(): seconds left out when they (and the fraction) are zero; fraction trimmed to 3/6/9 digits. */
export function javaLdt(s: string | null | undefined): string | null {
  if (s == null) return null;
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::(\d{2})(?:\.(\d+))?)?$/.exec(
    s.replace(' ', 'T')
  );
  if (!m) return s;
  const sec = m[3] ?? '00';
  let frac = (m[4] ?? '').replace(/0+$/, '');
  if (sec === '00' && frac === '') return `${m[1]}T${m[2]}`;
  if (frac === '') return `${m[1]}T${m[2]}:${sec}`;
  const len = frac.length <= 3 ? 3 : frac.length <= 6 ? 6 : 9;
  frac = frac.padEnd(len, '0');
  return `${m[1]}T${m[2]}:${sec}.${frac}`;
}

/** DayOfWeek name as Java capitalised it: "Monday". */
export function dayName(isoDate: string): string {
  const names = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday'
  ];
  return names[new Date(ldtMs(isoDate)).getUTCDay()];
}

/** Parts.part: runs one part of a merged response, null when it fails (logged by name and message only). */
export async function part<T>(
  name: string,
  f: () => Promise<T>
): Promise<T | null> {
  try {
    return await f();
  } catch (e) {
    console.warn(
      `[api] Merged endpoint part '${name}' left out: ${
        (e as Error)?.constructor?.name ?? 'Error'
      }: ${(e as Error)?.message ?? e}`
    );
    return null;
  }
}
