import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { levels, saveLevel } from '@/lib/server/org/job-catalog-service';

export const GET = route(async (_req, { user }) =>
  ok(await levels(user), 'OK')
);

export const POST = route(async (req, { user }) =>
  ok(await saveLevel(user, null, await readJson(req)), 'Job level added.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
