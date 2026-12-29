import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { tree, create } from '@/lib/server/org/org-unit-service';

/** GET /api/admin/org/units: all units (flat, with parentId), counts, heads and the company. */
export const GET = route(async (_req, { user }) => ok(await tree(user), 'OK'));

/** POST /api/admin/org/units: name, unitType, parentId, code, description, headUserId. */
export const POST = route(async (req, { user }) =>
  ok(await create(user, await readJson(req)), 'Unit created.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
