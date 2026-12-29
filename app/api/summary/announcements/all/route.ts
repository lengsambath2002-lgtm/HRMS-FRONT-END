import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { getActiveAnnouncements } from '@/lib/server/board/announcement-service';
import { caught } from '@/lib/server/employee/params';

/** UserSummaryController: GET /summary/announcements/all — active announcements I may see (pinned first). */
export const GET = route(async (_req, { user }) =>
  caught(
    async () =>
      ok(
        await getActiveAnnouncements(user),
        'Get all announcements successfully'
      ),
    (e) => ({
      status: 500,
      message: 'Failed to get all announcements: ' + e.message
    })
  )
);

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
