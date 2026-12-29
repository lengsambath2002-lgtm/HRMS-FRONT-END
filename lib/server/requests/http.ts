import 'server-only';
import type { NextRequest } from 'next/server';
import { badRequest } from '../http';
import type { ListQuery } from './engine';

/** Path id as a number, or 400 "The <name> is not valid." (porting guide). */
export function idParam(
  params: Record<string, string | string[]>,
  name = 'id'
): number {
  const raw = params[name];
  const n = Number(Array.isArray(raw) ? raw[0] : raw);
  if (!Number.isInteger(n) || n <= 0)
    throw badRequest(`The ${name} is not valid.`);
  return n;
}

/** The list query parameters of /v1/requests/mine and /v1/approvals. */
export function listQuery(req: NextRequest): ListQuery {
  const q = req.nextUrl.searchParams;
  return {
    docId: q.get('docId'),
    formId: q.get('formId'),
    status: q.get('status'),
    startDate: q.get('startDate'),
    endDate: q.get('endDate'),
    page: q.get('page'),
    size: q.get('size'),
    sortDirection: q.get('sortDirection'),
    dvsnCd: q.get('dvsn_CD') ?? q.get('dvsnCd'),
    scope: q.get('scope')
  };
}

/** A JSON body that may be missing (POST without a body). */
export async function optionalJson(
  req: Request
): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (!text.trim()) return {};
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    throw badRequest('The request could not be read. Check the data you sent.');
  }
}
