/**
 * The kinds of request decided on the Approvals page: its page, the menu that allows it, its name
 * and where its waiting count comes from. Shared by the page, the side menu and the phone tab bar.
 */
import type { ApprovalCounts } from '@/features/requests/hooks/useApprovalCounts';

export type ApprovalKind =
  | 'leave'
  | 'overtime'
  | 'forms'
  | 'profile'
  | 'signup';

export const APPROVAL_KINDS: {
  key: ApprovalKind;
  path: string;
  menu: string;
  /** other menus that also open it (request forms: anyone who approves leave or overtime) */
  alsoMenus?: string[];
  label: string;
  count: keyof ApprovalCounts;
}[] = [
  {
    key: 'leave',
    path: '/admin/leavems',
    menu: 'leavems',
    label: 'nav.leave',
    count: 'leavems'
  },
  {
    key: 'overtime',
    path: '/admin/otms',
    menu: 'otms',
    label: 'nav.overtime',
    count: 'otms'
  },
  {
    key: 'forms',
    path: '/admin/requests',
    menu: 'leavems',
    alsoMenus: ['otms'],
    label: 'forms.tab',
    count: 'forms'
  },
  {
    key: 'profile',
    path: '/admin/profile-changes',
    menu: 'profilechanges',
    label: 'nav.profilechanges',
    count: 'profilechanges'
  },
  {
    key: 'signup',
    path: '/admin/signups',
    menu: 'employees',
    label: 'signupReq.tab',
    count: 'signups'
  }
];

/** Every approvals page, so a menu item can show as active on any of them. */
export const APPROVAL_PATHS = APPROVAL_KINDS.map((k) => k.path);

/** The first approvals page this person may open, or null when they decide on nothing. */
export function firstApprovalPath(allowed: Set<string> | null): string | null {
  return APPROVAL_KINDS.find((k) => kindAllowed(k, allowed))?.path ?? null;
}

/** May this person use this kind's tab? */
export function kindAllowed(
  k: { menu: string; alsoMenus?: string[] },
  allowed: Set<string> | null
): boolean {
  return (
    !!allowed && [k.menu, ...(k.alsoMenus ?? [])].some((m) => allowed.has(m))
  );
}
