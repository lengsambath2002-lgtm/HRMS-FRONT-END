import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { createLogin } from '@/lib/server/employee/employee-service';
import { longVar } from '@/lib/server/employee/params';

/** EmployeeController: POST /admin/employees/{id}/login (a login with a temporary password). */
export const POST = route(async (_req, { user, params }) =>
  ok(await createLogin(user, longVar(params, 'id')), 'Login created.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
