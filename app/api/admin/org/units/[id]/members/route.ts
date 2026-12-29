import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { members, addMembers } from '@/lib/server/org/org-unit-service';
import { filter } from '@/lib/server/core/org-scope';
import { badRequest } from '@/lib/server/http';
import {
  boolParam,
  bodyLong,
  idParam,
  parseDay
} from '@/lib/server/org/common';

/** GET /api/admin/org/units/{id}/members?includeSubUnits=false: people the reader may see. */
export const GET = route(async (req, { user, params }) => {
  const id = idParam(params.id);
  const sub = boolParam(
    req.nextUrl.searchParams.get('includeSubUnits'),
    false,
    'includeSubUnits'
  );
  const list = await members(user, id, sub);
  return ok(await filter(user, list, (m) => m.id as number), 'OK');
});

/** POST /api/admin/org/units/{id}/members: userIds, effectiveDate (optional), reason (optional). */
export const POST = route(async (req, { user, params }) => {
  const id = idParam(params.id);
  const body = (await readJson<Record<string, unknown>>(req)) ?? {};
  const ids: number[] = [];
  if (Array.isArray(body.userIds)) {
    for (const o of body.userIds) {
      const n = bodyLong(o, 'userIds');
      if (n == null) throw badRequest('The userIds is not valid.');
      ids.push(n);
    }
  }
  const raw = body.effectiveDate;
  const day =
    raw == null || String(raw).trim() === ''
      ? null
      : parseDay(String(raw).substring(0, 10), '');
  const reason = body.reason == null ? null : String(body.reason);
  return ok(
    await addMembers(user, id, ids, day, reason),
    'Moved ' + ids.length + ' employee(s).'
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
