import { route } from '@/lib/server/route';
import { ApiError, fail, ok } from '@/lib/server/http';
import { deleteAuth } from '@/lib/server/summary/user-summary-service';
import { jsonObject } from '@/lib/server/employee/params';

/**
 * UserSummaryController: PUT /summary/delete-auth {userId, useInttId, otpCode} — the employee deletes their own
 * sign-in after confirming the emailed code. A refusal keeps its status and message.
 */
export const PUT = route(async (req, { user }) => {
  const b = await jsonObject(req);
  const str = (v: unknown) => (v == null ? null : String(v));
  try {
    const refused = await deleteAuth(user, {
      userId: str(b.userId),
      useInttId: str(b.useInttId),
      otpCode: str(b.otpCode)
    });
    if (refused) return fail(refused.status, refused.message);
    return ok(null, 'Auth deletion successful');
  } catch (e) {
    if (e instanceof ApiError)
      return fail(500, 'Error deleting auth: ' + e.message);
    throw e;
  }
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
