/**
 * GET /v1/me/bootstrap: what the app shell needs on every page, in one request
 * (session, logged-in user, access, branding, LEAVE approvers, today's check-in, badge counts).
 *
 * Fetched at most once per page load (per sign-in token) and shared. The single-endpoint helpers
 * (getSession, getLoggedInUserSummary, getMyAccess, getBranding, getApprover, the badge counts and
 * the Scan button) answer from it while it is fresh, so the shell's on-mount calls become one
 * request. Later calls (after an action, or on a page opened later) use their own endpoint, as
 * before. A part that is null (failed on the server) or invalidated also falls back to its endpoint.
 */
import { api } from '@/features/auth/api/inteceptor';
import { sharedRequest } from '@/lib/sharedRequest';
import { defaultBadgeRanges, type BadgeCounts } from '@/lib/api/badges';

export type Bootstrap = {
  session: any;
  user: any;
  access: any;
  branding: any;
  approvers: any;
  checkinToday: any;
  badges: BadgeCounts | null;
};
export type BootstrapPart = keyof Bootstrap;

/** How long after it arrives the bootstrap still counts as "this page load". */
const FRESH_MS = 10_000;

let loaded: { token: string; at: number; data: Bootstrap } | null = null;
// parts invalidated since the bootstrap arrived (e.g. branding saved): read from their endpoint
const stale = new Set<BootstrapPart>();

const tokenNow = () =>
  typeof window === 'undefined' ? null : localStorage.getItem('tid');

/** The bootstrap for the current token, or null (signed out, or the request failed). */
export function loadBootstrap(): Promise<Bootstrap | null> {
  const tid = tokenNow();
  if (!tid) return Promise.resolve(null);
  // never expires: one request per page load; a failure is kept as null (callers fall back)
  return sharedRequest(
    `bootstrap:${tid}`,
    () =>
      api
        .get('/api/v1/me/bootstrap', {
          headers: { Authorization: `Bearer ${tid}` },
          params: defaultBadgeRanges()
        })
        .then((r) => {
          const data = (r.data?.payload || null) as Bootstrap | null;
          if (data) {
            loaded = { token: tid, at: Date.now(), data };
            stale.clear();
          }
          return data;
        })
        .catch(() => null),
    Number.POSITIVE_INFINITY
  );
}

/**
 * One part of this page load's bootstrap, or undefined when the caller should ask the part's own
 * endpoint (bootstrap too old, part invalidated, part null, or bootstrap unavailable).
 */
export async function bootstrapPart<K extends BootstrapPart>(
  part: K
): Promise<Bootstrap[K] | undefined> {
  const tid = tokenNow();
  if (!tid) return undefined;
  if (loaded && loaded.token === tid && Date.now() - loaded.at >= FRESH_MS)
    return undefined;
  const data = await loadBootstrap();
  if (
    !data ||
    !loaded ||
    loaded.token !== tid ||
    stale.has(part) ||
    Date.now() - loaded.at >= FRESH_MS
  )
    return undefined;
  const value = data[part];
  return value == null ? undefined : value;
}

/** Response shaped like the axios reply of the part's own endpoint (`r.data.payload`). */
export const asResponse = (payload: any) =>
  ({
    data: { status: true, statusCode: 200, message: 'OK', payload },
    status: 200
  }) as any;

/**
 * The part from the bootstrap (as an axios-like reply) when fresh, otherwise `fallback()`
 * (the part's own endpoint).
 */
export async function viaBootstrap<T = any>(
  part: BootstrapPart,
  fallback: () => Promise<T>
): Promise<T> {
  const value = await bootstrapPart(part);
  return value === undefined ? fallback() : (asResponse(value) as T);
}

/** Stop answering these parts (or all) from the bootstrap: the next read asks the endpoint. */
export function invalidateBootstrap(...parts: BootstrapPart[]) {
  if (!parts.length) {
    if (loaded) loaded.at = 0;
    return;
  }
  parts.forEach((p) => stale.add(p));
}
