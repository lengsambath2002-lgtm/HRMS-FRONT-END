import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { createDepartment } from '@/lib/server/org/department-service';

/** POST /api/admin/department: creates a department in the HR admin's company. */
export const POST = route(async (req, { user }) =>
  ok(
    await createDepartment(user, (await readJson(req)) ?? {}),
    'Department created successfully'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
