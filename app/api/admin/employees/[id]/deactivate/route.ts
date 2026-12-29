import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { setActive } from '@/lib/server/employee/employee-service';
import { longVar } from '@/lib/server/employee/params';

/** EmployeeController: POST /admin/employees/{id}/deactivate */
export const POST = route(async (_req, { user, params }) =>
  ok(
    await setActive(user, longVar(params, 'id'), false),
    'Employee deactivated.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
