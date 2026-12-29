/**
 * Sidebar / tab-bar badge numbers: requests waiting for my decision from GET /v1/approvals/counts, the
 * rest (sign-ups, locked accounts, profile changes, board) from one GET /v1/me/badge-counts.
 * Shared by components/dashboard-nav.tsx and features/requests/hooks/useApprovalCounts.ts
 * (same cache key, so the numbers match and nothing is fetched twice). The first read of a page
 * load comes from GET /v1/me/bootstrap (lib/api/bootstrap.ts).
 */
import { api } from '@/features/auth/api/inteceptor';
import { invalidateShared, sharedRequest } from '@/lib/sharedRequest';
// circular with bootstrap.ts on purpose: each only uses the other inside functions
import { bootstrapPart, invalidateBootstrap } from '@/lib/api/bootstrap';

export type BadgeCounts = {
  /** HR admins only (null for everyone else) */
  pendingSignups: number | null;
  lockedAccounts: number | null;
  pendingProfileChanges: number | null;
  /** Leave / overtime requests waiting (null when the caller may not open the approval lists) */
  pendingLeave: number | null;
  pendingOvertime: number | null;
  /** request forms waiting for my decision */
  pendingForms?: number | null;
  /** board posts I have not opened / must-read posts I have not confirmed */
  boardUnread?: number | null;
  boardToConfirm?: number | null;
};

export type BadgeRanges = {
  leaveStartDate: string;
  leaveEndDate: string;
  overtimeStartDate: string;
  overtimeEndDate: string;
};

// The browser works out the dates (UTC day, JS setMonth rolls over at month ends), as the
// list calls did, and sends them so the server counts exactly the same range.
const day = (d: Date) => d.toISOString().split('T')[0];
const shift = (months: number) => {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d;
};

/** Leave: one month back to one month ahead. Overtime: one month back to today. */
export function defaultBadgeRanges(): BadgeRanges {
  return {
    leaveStartDate: day(shift(-1)),
    leaveEndDate: day(shift(1)),
    overtimeStartDate: day(shift(-1)),
    overtimeEndDate: day(new Date())
  };
}

const PREFIX = 'badge:me:';

/** Open requests waiting for my decision (leave, overtime, attendance corrections, HR forms). */
export type RequestCounts = {
  open: number;
  byKind: Partial<
    Record<'LEAVE' | 'OVERTIME' | 'ATTENDANCE_CORRECTION' | 'CUSTOM', number>
  >;
};

/** GET /v1/approvals/counts, shared by every badge on the page (null when signed out or it failed). */
export function getMyRequestCounts(): Promise<RequestCounts | null> {
  const tid =
    typeof window === 'undefined' ? null : localStorage.getItem('tid');
  if (!tid) return Promise.resolve(null);
  return sharedRequest(`${PREFIX}${tid}:approvals`, async () => {
    const res = await api.get('/api/v1/approvals/counts', {
      headers: { Authorization: `Bearer ${tid}` }
    });
    return (res.data?.payload || null) as RequestCounts | null;
  });
}

/** All badge numbers (null when signed out or the request failed). */
export function getMyBadgeCounts(
  ranges: Partial<BadgeRanges> = {}
): Promise<BadgeCounts | null> {
  const tid =
    typeof window === 'undefined' ? null : localStorage.getItem('tid');
  if (!tid) return Promise.resolve(null);
  const defaults = defaultBadgeRanges();
  const r: BadgeRanges = { ...defaults, ...ranges };
  const isDefault = (Object.keys(r) as (keyof BadgeRanges)[]).every(
    (k) => r[k] === defaults[k]
  );
  return sharedRequest(
    `${PREFIX}${tid}:${Object.values(r).join(':')}`,
    async () => {
      if (isDefault) {
        // first read of the page load: the bootstrap already has them (same ranges)
        const fromBoot = await bootstrapPart('badges');
        if (fromBoot) return fromBoot;
      }
      const res = await api.get('/api/v1/me/badge-counts', {
        headers: { Authorization: `Bearer ${tid}` },
        params: r
      });
      return (res.data?.payload || null) as BadgeCounts | null;
    }
  );
}

// The sidebar is mounted twice (desktop + phone drawer) and the tab bar listens too: several
// listeners invalidate for the same change. Only the first within this window drops the cache,
// so they all share one fresh request.
const INVALIDATE_DEDUPE_MS = 300;
let lastInvalidated = 0;

/**
 * Forget cached numbers (after an approval or an account change) so the next read is fresh.
 * `force`: always drop them, even right after another listener did (the code that changed
 * something calls it with force before telling the badges, so no listener can be skipped
 * onto a count that was read before the change).
 */
export function invalidateBadgeCounts(force = false) {
  const now = Date.now();
  if (!force && now - lastInvalidated < INVALIDATE_DEDUPE_MS) return;
  lastInvalidated = now;
  invalidateShared(PREFIX);
  invalidateBootstrap('badges');
}
