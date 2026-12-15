'use client';
/**
 * Requests waiting for a decision (leave, overtime, request forms, profile changes, sign-ups), for the Approvals
 * page and the phone tab bar.
 * Reads the same GET /v1/me/badge-counts (same ranges and cache key) as the sidebar badges
 * (components/dashboard-nav.tsx), so the numbers match and nothing is fetched twice.
 */
import { useEffect, useState } from 'react';
import { APPROVAL_EVENT } from '@/lib/deviceRefresh';
import { getMyBadgeCounts, invalidateBadgeCounts } from '@/lib/api/badges';

export type ApprovalCounts = {
  leavems?: number;
  otms?: number;
  /** request forms (allowance, trip, attendance correction, ...) waiting for me */
  forms?: number;
  profilechanges?: number;
  signups?: number;
};

/** Menu labels whose requests are decided on the Approvals page ('employees': sign-ups). */
export const APPROVAL_MENUS = [
  'leavems',
  'otms',
  'profilechanges',
  'employees'
];

/** allowed: the menu labels the user may open (null while unknown). */
export function useApprovalCounts(allowed: Set<string> | null): ApprovalCounts {
  const [counts, setCounts] = useState<ApprovalCounts>({});
  const key = allowed ? Array.from(allowed).sort().join(',') : '';
  // goes up when a request is approved / rejected, to fetch fresh numbers
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const onChange = () => {
      invalidateBadgeCounts();
      setTick((n) => n + 1);
    };
    window.addEventListener(APPROVAL_EVENT, onChange);
    return () => window.removeEventListener(APPROVAL_EVENT, onChange);
  }, []);

  useEffect(() => {
    if (!allowed) return;
    if (!APPROVAL_MENUS.some((m) => allowed.has(m))) return;
    let cancelled = false;
    getMyBadgeCounts()
      .then((c) => {
        if (cancelled || !c) return;
        const patch: ApprovalCounts = {};
        if (allowed.has('leavems')) patch.leavems = Number(c.pendingLeave) || 0;
        if (allowed.has('otms')) patch.otms = Number(c.pendingOvertime) || 0;
        if (allowed.has('leavems') || allowed.has('otms'))
          patch.forms = Number(c.pendingForms) || 0;
        if (allowed.has('profilechanges'))
          patch.profilechanges = Number(c.pendingProfileChanges) || 0;
        if (allowed.has('employees'))
          patch.signups = Number(c.pendingSignups) || 0;
        setCounts((prev) => ({ ...prev, ...patch }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);

  return counts;
}
