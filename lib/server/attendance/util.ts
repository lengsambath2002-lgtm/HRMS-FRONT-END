import 'server-only';
import type { NextRequest } from 'next/server';
import { badRequest } from '../http';

/**
 * Small helpers shared by the attendance, check-in and schedule routes: Spring-style parameter parsing
 * (GlobalException's "The x is required." / "The x is not valid.") and java.time formatting.
 */

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date "yyyy-MM-dd" (LocalDate.parse). */
export function isIsoDate(s: unknown): s is string {
  if (typeof s !== 'string' || !ISO_DATE.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** @RequestParam @DateTimeFormat(iso = DATE) LocalDate name (required). */
export function dateParam(req: NextRequest, name: string): string {
  const v = req.nextUrl.searchParams.get(name);
  if (v == null) throw badRequest(`The ${name} is required.`);
  if (!isIsoDate(v.trim())) throw badRequest(`The ${name} is not valid.`);
  return v.trim();
}

/** @RequestParam String name (required; an empty value is accepted, as Spring did). */
export function stringParam(req: NextRequest, name: string): string {
  const v = req.nextUrl.searchParams.get(name);
  if (v == null) throw badRequest(`The ${name} is required.`);
  return v;
}

/** @RequestParam(required = false) String name. */
export function optionalParam(req: NextRequest, name: string): string | null {
  return req.nextUrl.searchParams.get(name);
}

/** @RequestParam int / long name (required). */
export function intParam(req: NextRequest, name: string): number {
  const v = req.nextUrl.searchParams.get(name);
  if (v == null) throw badRequest(`The ${name} is required.`);
  if (!/^[+-]?\d+$/.test(v.trim()))
    throw badRequest(`The ${name} is not valid.`);
  return Number(v.trim());
}

/** @PathVariable long/int: 400 "The <name> is not valid." when it is not a whole number. */
export function pathId(
  params: Record<string, string | string[]>,
  key: string,
  name = key
): number {
  const raw = params[key];
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (v == null || !/^[+-]?\d+$/.test(v) || !Number.isSafeInteger(Number(v)))
    throw badRequest(`The ${name} is not valid.`);
  return Number(v);
}

/** A JSON object body (Map<String, Object>); anything else is Spring's unreadable-body 400. */
export function asObject(body: unknown): Record<string, any> {
  if (body == null || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
  return body as Record<string, any>;
}

/** "08:01:30" / "08:01:30.123456" → LocalTime.toString(): "08:01:30", "08:01" when seconds are 0. */
export function javaTime(t: string | null | undefined): string | null {
  if (t == null) return null;
  const m = /^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?/.exec(t);
  if (!m) return t;
  const [, hh, mm, ss = '00', frac = ''] = m;
  const f = frac.replace(/0+$/, '');
  if (f) {
    const len = f.length <= 3 ? 3 : f.length <= 6 ? 6 : 9;
    return `${hh}:${mm}:${ss}.${f.padEnd(len, '0')}`;
  }
  return ss === '00' ? `${hh}:${mm}` : `${hh}:${mm}:${ss}`;
}

/** java.sql.Time.toString(): "HH:mm:ss" (fraction dropped). */
export function sqlTime(t: string | null | undefined): string | null {
  if (t == null) return null;
  return t.length > 8 ? t.substring(0, 8) : t;
}

/** Seconds since midnight of "HH:mm[:ss[.f]]", or null. */
export function secondsOf(t: string | null | undefined): number | null {
  if (t == null) return null;
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(t.trim());
  if (!m) return null;
  const h = Number(m[1]),
    mi = Number(m[2]),
    s = Number(m[3] ?? 0);
  if (h > 23 || mi > 59 || s > 59) return null;
  return h * 3600 + mi * 60 + s;
}

/** Seconds since midnight → "HH:mm:ss". Wraps around midnight like LocalTime.plus. */
export function hms(total: number): string {
  const t = ((Math.floor(total) % 86400) + 86400) % 86400;
  const h = Math.floor(t / 3600),
    m = Math.floor((t % 3600) / 60),
    s = t % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(
    s
  ).padStart(2, '0')}`;
}

/** Days between two ISO dates (ChronoUnit.DAYS.between). */
export function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000
  );
}

/** ISO date plus n days. */
export function plusDays(date: string, n: number): string {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday, for an ISO date. */
export function dayOfWeek(date: string): number {
  return new Date(date + 'T00:00:00Z').getUTCDay();
}

/** String(o).trim(), null when empty (CheckInService.str). */
export function str(o: unknown): string | null {
  if (o == null) return null;
  const s = String(o).trim();
  return s === '' ? null : s;
}

/** Double.valueOf-ish (CheckInService.num): numbers pass, numeric strings parse, anything else null. */
export function num(o: unknown): number | null {
  if (o == null || o === '') return null;
  if (typeof o === 'number') return Number.isFinite(o) ? o : null;
  if (typeof o === 'boolean' || typeof o === 'object') return null;
  const s = String(o).trim();
  if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?[dDfF]?$/.test(s)) return null;
  const n = Number(s.replace(/[dDfF]$/, ''));
  return Number.isFinite(n) ? n : null;
}

/** Long.valueOf(String.valueOf(o)) or null when it is not a whole number. */
export function longOf(o: unknown): number | null {
  if (o == null) return null;
  const s = String(o).trim();
  if (!/^[+-]?\d+$/.test(s)) return null;
  const n = Number(s);
  return Number.isSafeInteger(n) ? n : null;
}

/** String(o) as Java's String.valueOf printed it (whole doubles as "3.0" are not reproduced). */
export const jstr = (o: unknown) =>
  o === null || o === undefined ? 'null' : String(o);
