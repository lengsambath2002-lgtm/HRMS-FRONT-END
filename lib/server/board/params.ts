import 'server-only';
import type { NextRequest } from 'next/server';
import { badRequest, readJson } from '@/lib/server/http';

/** A Long path variable / request param: 400 "The <name> is not valid." when not a whole number. */
export function longParam(
  raw: string | string[] | null | undefined,
  name: string
): number {
  const s = Array.isArray(raw) ? raw[0] : raw;
  if (
    s == null ||
    !/^[+-]?\d+$/.test(s.trim()) ||
    !Number.isSafeInteger(Number(s))
  ) {
    throw badRequest(`The ${name} is not valid.`);
  }
  return Number(s);
}

/** Optional Long request param (absent or empty → null). */
export function optLong(req: NextRequest, name: string): number | null {
  const v = req.nextUrl.searchParams.get(name);
  return v == null || v === '' ? null : longParam(v, name);
}

/** int request param with a default. */
export function intParam(req: NextRequest, name: string, def: number): number {
  const v = req.nextUrl.searchParams.get(name);
  if (v == null || v === '') return def;
  const n = longParam(v, name);
  if (n > 2147483647 || n < -2147483648)
    throw badRequest(`The ${name} is not valid.`);
  return n;
}

/** @RequestBody Map<String, Object>: a JSON object, else 400. */
export async function readMap(req: Request): Promise<Record<string, unknown>> {
  const body = await readJson<unknown>(req);
  if (body == null || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
  return body as Record<string, unknown>;
}
