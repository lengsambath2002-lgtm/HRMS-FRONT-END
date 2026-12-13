'use client';
import { useEffect, useState } from 'react';
import {
  getMyAccess,
  PERMISSION_NAV
} from '@/features/employees/api/management';

/** Sidebar labels that management permissions control (everything else follows the built-in role). */
export const MANAGED_LABELS = [
  'leavems',
  'otms',
  'attms',
  'employees',
  'organization',
  'ums',
  'roles',
  'devicems',
  'snp',
  'companies'
];

export type MyAccess = {
  /** Management menus the user may open, from their company role's permissions */
  labels: Set<string>;
  /** The company role's permission keys, e.g. settings.manage, roles.manage */
  permissions: string[];
  /** The company role's name, e.g. "HR Admin", "Company Admin", "Team Leader" */
  roleName: string | null;
  /** The built-in role it is based on: HR_ADMIN, MANAGER_ADMIN, CEO or USER */
  baseRole: string | null;
  /** Whose data the role sees: SELF, TEAM, UNIT, COMPANY ... */
  dataScope: string | null;
  platformAdmin: boolean;
};

/**
 * The signed-in user's company role and permissions. Null while loading or if the access endpoint
 * is unavailable (callers then keep the role-based menu).
 */
export function useMyAccess(token: string | null) {
  return useMyAccessState(token).access;
}

/** Like useMyAccess, plus whether the answer has arrived (settled stays false while loading). */
export function useMyAccessState(token: string | null) {
  const [access, setAccess] = useState<MyAccess | null>(null);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    getMyAccess()
      .then((res) => {
        if (cancelled) return;
        const payload = res.data?.payload || {};
        const labels = new Set<string>();
        (payload.permissions || []).forEach((p: string) =>
          (PERMISSION_NAV[p] || []).forEach((l) => labels.add(l))
        );
        if (payload.platformAdmin) labels.add('companies');
        setAccess({
          labels,
          permissions: payload.permissions || [],
          roleName: payload.roleName ?? null,
          baseRole: payload.baseRole ?? null,
          dataScope: payload.dataScope ?? null,
          platformAdmin: !!payload.platformAdmin
        });
      })
      .catch(() => !cancelled && setAccess(null))
      .finally(() => !cancelled && setSettled(true));
    return () => {
      cancelled = true;
    };
  }, [token]);

  return { access, settled };
}

/** Which management menus the signed-in user may see (null while loading or unavailable). */
export function useNavAccess(token: string | null) {
  return useMyAccess(token)?.labels ?? null;
}
