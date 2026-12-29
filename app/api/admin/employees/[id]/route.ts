import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { update } from '@/lib/server/employee/employee-service';
import { jsonObject, longVar } from '@/lib/server/employee/params';

/** EmployeeController: PUT /admin/employees/{id} */
export const PUT = route(async (req, { user, params }) =>
  ok(
    await update(user, longVar(params, 'id'), await jsonObject(req)),
    'Employee updated.'
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
