import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { getUserLogInWithManagersDto } from '@/lib/server/employee/manage-user-service';
import { caught } from '@/lib/server/employee/params';

/** UserSummaryController: GET /summary/getManagerApprover?requestType — my approvers and HR referrer. */
export const GET = route(async (req, { user }) =>
  caught(
    async () =>
      ok(
        await getUserLogInWithManagersDto(
          user,
          req.nextUrl.searchParams.get('requestType')
        ),
        'Get user with manager successfully'
      ),
    (e) => ({
      status: 500,
      message: 'Fail to Get user with manager : ' + e.message
    })
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
