import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { grades, saveGrade } from '@/lib/server/org/job-catalog-service';

export const GET = route(async (_req, { user }) =>
  ok(await grades(user), 'OK')
);

export const POST = route(async (req, { user }) =>
  ok(await saveGrade(user, null, await readJson(req)), 'Career grade added.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
