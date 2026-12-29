import { route } from '@/lib/server/route';
import { ok, readJson } from '@/lib/server/http';
import { preview } from '@/lib/server/core/approval-workflow-service';
import { requireSees } from '@/lib/server/core/org-scope';
import { badRequest } from '@/lib/server/http';
import { numParam } from '@/lib/server/org/common';

/** GET /api/admin/org/workflows/preview?userId&requestType=LEAVE: who would approve. */
export const GET = route(async (req, { user }) => {
  const userId = numParam(req.nextUrl.searchParams.get('userId'), 'userId');
  if (userId == null)
    throw badRequest(
      "Required request parameter 'userId' for method parameter type Long is not present"
    );
  const type = req.nextUrl.searchParams.get('requestType') || 'LEAVE';
  await requireSees(user, userId);
  return ok(await preview(user, userId, type), 'OK');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
