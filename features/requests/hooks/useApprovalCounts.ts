'use client';
/**
 * What waits for my decision, for the Approve page and the phone tab bar: requests (leave, overtime and HR's
 * forms, from GET /v1/approvals/counts), profile changes and sign-ups (GET /v1/me/badge-counts).
 * Same shared reads (and cache keys) as the sidebar badges (components/dashboard-nav.tsx), so the numbers
 * match and nothing is fetched twice.
 */
import { useEffect, useState } from 'react';
import { APPROVAL_EVENT } from '@/lib/deviceRefresh';
import {
  getMyBadgeCounts,
  getMyRequestCounts,
  invalidateBadgeCounts
} from '@/lib/api/badges';
import { APPROVAL_KINDS, kindAllowed } from '@/features/requests/approvalKinds';

export type ApprovalCounts = {
  /** every open request waiting for me */
  requests?: number;
  leave?: number;
  overtime?: number;
  /** attendance corrections and HR's own forms */
  forms?: number;
  profilechanges?: number;
  signups?: number;
};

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
    // profile changes decided (ProfileChangesReview) or other HR work: its tab count too
    window.addEventListener('cohr:hr-badges', onChange);
    return () => {
      window.removeEventListener(APPROVAL_EVENT, onChange);
      window.removeEventListener('cohr:hr-badges', onChange);
    };
  }, []);

  useEffect(() => {
    if (!allowed) return;
    const may = (k: string) =>
      kindAllowed(APPROVAL_KINDS.find((x) => x.key === k)!, allowed);
    if (!APPROVAL_KINDS.some((k) => kindAllowed(k, allowed))) return;
    let cancelled = false;
    Promise.all([
      may('profile') || may('signup')
        ? getMyBadgeCounts().catch(() => null)
        : Promise.resolve(null),
      may('requests')
        ? getMyRequestCounts().catch(() => null)
        : Promise.resolve(null)
    ]).then(([c, r]) => {
      if (cancelled) return;
      const patch: ApprovalCounts = {};
      if (r) {
        const by = r.byKind ?? {};
        patch.requests = Number(r.open) || 0;
        patch.leave = Number(by.LEAVE) || 0;
        patch.overtime = Number(by.OVERTIME) || 0;
        patch.forms =
          (Number(by.ATTENDANCE_CORRECTION) || 0) + (Number(by.CUSTOM) || 0);
      }
      if (c && may('profile'))
        patch.profilechanges = Number(c.pendingProfileChanges) || 0;
      if (c && may('signup')) patch.signups = Number(c.pendingSignups) || 0;
      setCounts((prev) => ({ ...prev, ...patch }));
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);

  return counts;
}
