import 'server-only';
import { ApiError, badRequest, fail, readJson } from '../http';
import type { Role } from '../access-policy';

/**
 * Request parsing shared by the employee and summary routes, with Spring's GlobalException messages
 * ("The <name> is not valid." / "The <name> is required.").
 */

const ROLES: Role[] = ['MANAGER_ADMIN', 'HR_ADMIN', 'USER', 'CEO'];

/** A path variable as a string (Next gives string | string[]). */
export function pathVar(
  params: Record<string, string | string[]>,
  name: string
): string {
  const v = params[name];
  const s = Array.isArray(v) ? v.join('/') : v;
  if (s == null) throw badRequest(`The ${name} is required.`);
  return decodeURIComponent(s);
}

/** A Long path variable (400 "The <name> is not valid." when not a whole number). */
export function longVar(
  params: Record<string, string | string[]>,
  name: string
): number {
  return toLong(pathVar(params, name), name);
}

export function toLong(raw: string, name: string): number {
  const t = raw.trim();
  if (!/^-?\d+$/.test(t)) throw badRequest(`The ${name} is not valid.`);
  const n = Number(t);
  if (!Number.isSafeInteger(n)) throw badRequest(`The ${name} is not valid.`);
  return n;
}

/** Spring's List<String> path variable: comma-separated, trimmed, blanks dropped. */
export function listVar(
  params: Record<string, string | string[]>,
  name: string
): string[] {
  return pathVar(params, name)
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
}

/** Role enum path variable (exact enum name, like Spring's StringToEnumConverter after trim). */
export function roleOf(raw: string, name = 'role'): Role {
  const t = raw.trim();
  if (!(ROLES as string[]).includes(t))
    throw badRequest(`The ${name} is not valid.`);
  return t as Role;
}

/** Set<Role> path variable (comma-separated). */
export function rolesVar(
  params: Record<string, string | string[]>,
  name: string
): Role[] {
  const out = new Set<Role>();
  for (const part of pathVar(params, name).split(',')) {
    if (part.trim() === '') continue;
    out.add(roleOf(part, name));
  }
  return [...out];
}

/** Optional Long query parameter. */
export function longParam(sp: URLSearchParams, name: string): number | null {
  const v = sp.get(name);
  if (v == null || v.trim() === '') return null;
  return toLong(v, name);
}

/** Optional Integer query parameter. */
export function intParam(sp: URLSearchParams, name: string): number | null {
  const v = sp.get(name);
  if (v == null || v.trim() === '') return null;
  const n = toLong(v, name);
  if (n > 2147483647 || n < -2147483648)
    throw badRequest(`The ${name} is not valid.`);
  return n;
}

/** Required int query parameter (400 "The <name> is required." when missing). */
export function requiredIntParam(sp: URLSearchParams, name: string): number {
  const v = sp.get(name);
  if (v == null) throw badRequest(`The ${name} is required.`);
  const n = intParam(sp, name);
  if (n == null) throw badRequest(`The ${name} is not valid.`);
  return n;
}

/** Optional ISO date query parameter ("yyyy-MM-dd"); 400 when it is not a real date. */
export function dateParam(sp: URLSearchParams, name: string): string | null {
  const v = sp.get(name);
  if (v == null || v.trim() === '') return null;
  const t = v.trim();
  if (!isIsoDate(t)) throw badRequest(`The ${name} is not valid.`);
  return t;
}

export function requiredDateParam(sp: URLSearchParams, name: string): string {
  if (sp.get(name) == null) throw badRequest(`The ${name} is required.`);
  const d = dateParam(sp, name);
  if (d == null) throw badRequest(`The ${name} is not valid.`);
  return d;
}

export function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Body that may be absent (@RequestBody(required = false)): null when empty. */
export async function optionalJson<T = any>(req: Request): Promise<T | null> {
  const text = await req.text();
  if (text.trim() === '') return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
}

/** Required JSON object body (Map<String, Object>). */
export async function jsonObject(req: Request): Promise<Record<string, any>> {
  const b = await readJson<unknown>(req);
  if (b == null || typeof b !== 'object' || Array.isArray(b)) {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
  return b as Record<string, any>;
}

/**
 * Controllers that caught exceptions themselves and answered `<prefix><message>` with a status:
 * our own ApiErrors keep their text after the prefix; anything unexpected keeps the generic 500.
 */
export async function caught(
  fn: () => Promise<Response>,
  map: (e: ApiError) => { status: number; message: string }
): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ApiError) {
      const r = map(e);
      return fail(r.status, r.message);
    }
    throw e;
  }
}
