import 'server-only';
import type { NextRequest } from 'next/server';
import { badRequest, readJson } from '../http';

/** Request parsing the auth/platform routes share, with Spring's GlobalException messages. */

const UNREADABLE = 'The request could not be read. Check the data you sent.';

/** @RequestBody Map<String, ?>: a JSON object, else 400. */
export async function jsonObject(
  req: NextRequest
): Promise<Record<string, unknown>> {
  const b = await readJson(req);
  if (b == null || typeof b !== 'object' || Array.isArray(b))
    throw badRequest(UNREADABLE);
  return b as Record<string, unknown>;
}

/** @RequestBody(required = false) Map: null when there is no body. */
export async function optionalJsonObject(
  req: NextRequest
): Promise<Record<string, unknown> | null> {
  const text = await req.text();
  if (text.trim() === '') return null;
  let b: unknown;
  try {
    b = JSON.parse(text);
  } catch {
    throw badRequest(UNREADABLE);
  }
  if (b == null) return null;
  if (typeof b !== 'object' || Array.isArray(b)) throw badRequest(UNREADABLE);
  return b as Record<string, unknown>;
}

/** @RequestBody List<?>: a JSON array, else 400. */
export async function jsonArray(req: NextRequest): Promise<unknown[]> {
  const b = await readJson(req);
  if (!Array.isArray(b)) throw badRequest(UNREADABLE);
  return b;
}

/** A Map<String, String> value. */
export function text(
  body: Record<string, unknown> | null,
  key: string
): string | null {
  const v = body?.[key];
  if (v == null) return null;
  return typeof v === 'string'
    ? v
    : typeof v === 'object'
    ? JSON.stringify(v)
    : String(v);
}

export function requiredParam(req: NextRequest, name: string): string {
  const v = req.nextUrl.searchParams.get(name);
  if (v == null) throw badRequest('The ' + name + ' is required.');
  return v;
}

export const optionalParam = (req: NextRequest, name: string): string | null =>
  req.nextUrl.searchParams.get(name);

/** int/Integer query parameter: def when absent, 400 "The <name> is not valid." when not a whole number. */
export function intParam(req: NextRequest, name: string, def: number): number;
export function intParam(
  req: NextRequest,
  name: string,
  def: null
): number | null;
export function intParam(
  req: NextRequest,
  name: string,
  def: number | null
): number | null {
  const v = req.nextUrl.searchParams.get(name);
  if (v == null || v === '') return def;
  if (!/^[+-]?\d+$/.test(v.trim()) || Math.abs(Number(v)) > 2147483647)
    throw badRequest('The ' + name + ' is not valid.');
  return Number(v.trim());
}

/** A path variable (Next.js has already decoded it). */
export function pathParam(
  params: Record<string, string | string[]>,
  name: string
): string {
  const v = params[name];
  return Array.isArray(v) ? v.join('/') : v ?? '';
}
