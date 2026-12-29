import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { loggedInUserJson } from '@/lib/server/summary/user-summary-service';
import { caught } from '@/lib/server/employee/params';

/** UserSummaryController: GET /summary/logInUser — the signed-in employee (User entity JSON). */
export const GET = route(async (_req, { user }) =>
  caught(
    async () => ok(await loggedInUserJson(user), 'Get user login successfully'),
    (e) => ({ status: 500, message: 'Fail to Get user login: ' + e.message })
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
