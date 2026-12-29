import { route } from '@/lib/server/route';
import { syncLocalAccounts } from '@/lib/server/employee/user-sync-service';

/** UserManagementController: POST /admin/user_management/sync — plain text answer, like ResponseEntity<String>. */
export const POST = route(async (_req, { user }) => {
  const created = await syncLocalAccounts(user);
  return new Response(
    'User sync completed. ' + created + ' new login account(s) created.',
    {
      status: 200,
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' }
    }
  );
});

// API responses are per request (no build-time prerendering or caching)
export const dynamic = 'force-dynamic';
