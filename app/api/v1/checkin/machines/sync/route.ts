import { route } from '@/lib/server/route';
import { ok } from '@/lib/server/http';
import { syncMine } from '@/lib/server/checkin/machine-sync-service';

/**
 * CheckInController POST /v1/checkin/machines/sync?period=WEEK|MONTH|YEAR. Spring read the terminals over TCP
 * here; on Vercel this asks the office agent (scripts/zk-agent) to read them within a minute and answers with
 * the same shape (added 0, a message per machine). Message "Sync requested." instead of "Synced.".
 */
export const POST = route(async (req, { user }) => {
  const result = await syncMine(
    user,
    req.nextUrl.searchParams.get('period') ?? 'WEEK'
  );
  return ok(result, 'Sync requested.');
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
