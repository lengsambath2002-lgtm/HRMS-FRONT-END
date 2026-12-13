'use client';
/**
 * Leave and overtime requests waiting, for the Approval page and the phone tab bar.
 * Uses the same requests and cache keys as the sidebar badges (components/dashboard-nav.tsx),
 * so the numbers match and nothing is fetched twice.
 */
import { useEffect, useState } from 'react';
import { invalidateShared, sharedRequest } from '@/lib/sharedRequest';
import { APPROVAL_EVENT } from '@/lib/deviceRefresh';
import { leaveManagementList } from '@/features/leave/api/leaveManage';
import { allOverTimeRuquest } from '@/features/overtime/api/overTime';

export type ApprovalCounts = {
  leavems?: number;
  otms?: number;
};

const day = (d: Date) => d.toISOString().split('T')[0];
const shift = (months: number) => {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d;
};

/** allowed: the menu labels the user may open (null while unknown). */
export function useApprovalCounts(allowed: Set<string> | null): ApprovalCounts {
  const [counts, setCounts] = useState<ApprovalCounts>({});
  const key = allowed ? Array.from(allowed).sort().join(',') : '';
  // goes up when a request is approved / rejected, to fetch fresh numbers
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const onChange = (e: Event) => {
      const kind = (e as CustomEvent).detail;
      invalidateShared(kind === 'ot' ? 'badge:ot' : 'badge:leave');
      setTick((n) => n + 1);
    };
    window.addEventListener(APPROVAL_EVENT, onChange);
    return () => window.removeEventListener(APPROVAL_EVENT, onChange);
  }, []);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    const set = (patch: ApprovalCounts) =>
      !cancelled && setCounts((c) => ({ ...c, ...patch }));
    const total = (r: any) => Number(r?.data?.payload?.total_count) || 0;
    const page = { page: 0, size: 1, sort: 'DESC' };

    if (allowed.has('leavems')) {
      // same range as the sidebar: one month back to one month ahead
      const startDate = day(shift(-1));
      const endDate = day(shift(1));
      sharedRequest(`badge:leave:${startDate}:${endDate}`, () =>
        leaveManagementList({ startDate, endDate, pageable: page })
      )
        .then((r: any) => set({ leavems: total(r) }))
        .catch(() => {});
    }
    if (allowed.has('otms')) {
      // same range as the sidebar: one month back to today
      const startDate = day(shift(-1));
      const endDate = day(new Date());
      sharedRequest(`badge:ot:${startDate}:${endDate}`, () =>
        allOverTimeRuquest({ startDate, endDate, pageable: page })
      )
        .then((r: any) => set({ otms: total(r) }))
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);

  return counts;
}
