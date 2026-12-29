import 'server-only';
import { NextResponse } from 'next/server';
import { ApiError, badRequest, fail, ok } from '../http';

/** Request parsing helpers for the overtime and salary routes (Spring binding rules). */

export const UNREADABLE =
  'The request could not be read. Check the data you sent.';

/** A path variable that must be a whole number: 400 "The <name> is not valid." otherwise. */
export function pathInt(
  params: Record<string, string | string[]>,
  name: string
): number {
  const raw = params[name];
  const s = Array.isArray(raw) ? raw[0] : raw;
  if (s == null || !/^-?\d+$/.test(s.trim()))
    throw badRequest(`The ${name} is not valid.`);
  const n = Number(s.trim());
  if (!Number.isSafeInteger(n)) throw badRequest(`The ${name} is not valid.`);
  return n;
}

/** A required int request parameter (@RequestParam int). */
export function queryInt(sp: URLSearchParams, name: string): number {
  const s = sp.get(name);
  if (s == null || !/^-?\d+$/.test(s.trim()))
    throw badRequest(`The ${name} is not valid.`);
  return Number(s.trim());
}

/** Jackson Integer: number or numeric string; null/absent → null; anything else 400. */
export function intOrNull(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n =
    typeof v === 'number'
      ? v
      : typeof v === 'string' && /^\s*-?\d+\s*$/.test(v)
      ? Number(v)
      : NaN;
  if (!Number.isInteger(n)) throw badRequest(UNREADABLE);
  return n;
}

/** Jackson Double: number or numeric string; null/absent → null; anything else 400. */
export function doubleOrNull(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n =
    typeof v === 'number'
      ? v
      : typeof v === 'string' && v.trim() !== ''
      ? Number(v)
      : NaN;
  if (Number.isNaN(n)) throw badRequest(UNREADABLE);
  return n;
}

/** Jackson LocalDate ("yyyy-MM-dd", a real date); null/absent → null; anything else 400. */
export function dateOrNull(v: unknown): string | null {
  if (v == null || v === '') return null;
  const s = String(v);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw badRequest(UNREADABLE);
  const d = new Date(`${s}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().substring(0, 10) !== s)
    throw badRequest(UNREADABLE);
  return s;
}

/**
 * LocalDate.parse(s.trim(), ofPattern("yyyy-MM-dd")) with the SMART resolver: day 29–31 past the month's end is
 * moved back to its last day; anything else unreadable → null.
 */
export function parseSmartDate(raw: string | null): string | null {
  if (raw == null) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  let d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  if (d > last) d = last;
  return `${m[1]}-${m[2]}-${String(d).padStart(2, '0')}`;
}

/**
 * Runs a controller body that Spring wrapped in try/catch: errors become {status:false, statusCode, message:
 * prefix + message} with the exception's status (ApiErrors.statusOf). Unknown errors never leak their text.
 */
export async function wrapped<T>(
  prefix: string,
  message: string | ((payload: T) => string),
  fn: () => Promise<T>
): Promise<NextResponse> {
  try {
    const payload = await fn();
    return ok(
      payload,
      typeof message === 'function' ? message(payload) : message
    );
  } catch (e) {
    if (e instanceof ApiError) return fail(e.status, prefix + e.message);
    console.error('[api] unhandled error', e);
    return fail(500, prefix + 'Something went wrong.');
  }
}
