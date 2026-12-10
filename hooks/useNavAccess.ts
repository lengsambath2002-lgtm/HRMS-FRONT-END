'use client';
import { useEffect, useState } from 'react';
import { getMyAccess, PERMISSION_NAV } from '@/backend/management';

/** Sidebar labels that management permissions control (everything else follows the built-in role). */
export const MANAGED_LABELS = [
  'leavems',
  'otms',
  'attms',
  'sdw',
  'leavebalances',
  'employees',
  'organization',
  'ums',
  'roles',
  'devicems',
  'snp',
  'companies'
];

/**
 * Which management menus the signed-in user may see, from their company role's permissions.
 * Returns null while loading or if the access endpoint is unavailable (callers then keep the
 * role-based menu).
 */
export function useNavAccess(token: string | null) {
  const [labels, setLabels] = useState<Set<string> | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    getMyAccess()
      .then((res) => {
        if (cancelled) return;
        const payload = res.data?.payload || {};
        const set = new Set<string>();
        (payload.permissions || []).forEach((p: string) =>
          (PERMISSION_NAV[p] || []).forEach((l) => set.add(l))
        );
        if (payload.platformAdmin) set.add('companies');
        setLabels(set);
      })
      .catch(() => !cancelled && setLabels(null));
    return () => {
      cancelled = true;
    };
  }, [token]);

  return labels;
}
