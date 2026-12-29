import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { save } from '@/lib/server/core/company-rule-service';
import { readObject } from '@/lib/server/calendar/body';

/** PUT /api/v1/rules/{area}: save one area's rules (leave / overtime / attendance). */
export const PUT = route(async (req, { user, params }) => {
  const area = String(
    Array.isArray(params.area) ? params.area[0] : params.area
  );
  return ok(await save(user, area, await readObject(req)), 'Policy saved.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
