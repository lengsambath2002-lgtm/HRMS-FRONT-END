import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { create, list } from '@/lib/server/employee/employee-service';
import { jsonObject, longParam } from '@/lib/server/employee/params';

/** EmployeeController: GET /admin/employees?q&status&departmentId (HR admins, own company). */
export const GET = route(async (req, { user }) => {
  const sp = req.nextUrl.searchParams;
  return ok(
    await list(
      user,
      sp.get('q'),
      sp.get('status'),
      longParam(sp, 'departmentId')
    ),
    'OK'
  );
});

/** POST /admin/employees: add an employee; a login is created and a temporary password emailed. */
export const POST = route(async (req, { user }) =>
  ok(await create(user, await jsonObject(req)), 'Employee added.')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
