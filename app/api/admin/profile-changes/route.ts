import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { companyRequests } from '@/lib/server/employee/profile-service';

/** ProfileController: GET /admin/profile-changes?status (HR: my company's profile change requests). */
export const GET = route(async (req, { user }) =>
  ok(await companyRequests(user, req.nextUrl.searchParams.get('status')), 'OK')
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
