'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  APPROVAL_KINDS,
  APPROVAL_PATHS
} from '@/features/requests/approvalKinds';
import { cn } from '@/lib/utils';
import { Dispatch, SetStateAction, useEffect, useState } from 'react';
import { useSidebar } from '@/hooks/useSidebar';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import {
  APPROVAL_EVENT,
  setUmsPendingRefreshCallback
} from '@/lib/deviceRefresh';
import {
  getMyBadgeCounts,
  getMyRequestCounts,
  invalidateBadgeCounts
} from '@/lib/api/badges';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from './ui/tooltip';
import { CountBadge, UnreadDot } from './ui/badge';
import {
  Element3,
  CalendarTick,
  DocumentText,
  Timer1,
  Calendar2,
  Notepad2,
  Hierarchy2,
  Note,
  TaskSquare,
  Clock,
  UserTick,
  People,
  Setting4,
  Buildings2,
  ScanBarcode,
  Book1,
  UserEdit
} from 'iconsax-react';

interface DashboardNavProps {
  items: any[];
  setOpen?: Dispatch<SetStateAction<boolean>>;
  isMobileNav?: boolean;
  isMinimized?: boolean;
}

export function DashboardNav({
  items,
  setOpen,
  isMobileNav = false
}: DashboardNavProps) {
  const path = usePathname();
  const { isMinimized } = useSidebar();
  const [pendingUmsCount, setPendingUmsCount] = useState(0);
  const [pendingProfileCount, setPendingProfileCount] = useState(0);
  const [pendingSignupCount, setPendingSignupCount] = useState(0);
  // leave, overtime, attendance corrections and HR forms waiting for my decision
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [boardUnread, setBoardUnread] = useState(0);
  const [boardToConfirm, setBoardToConfirm] = useState(0);
  const { t } = useI18n();
  // Menu title in the chosen language (falls back to the English title).
  const navTitle = (item: any) => {
    const key = `nav.${item.label}`;
    const text = t(key);
    return text === key ? item.title : text;
  };

  // Requests waiting for my decision from GET /v1/approvals/counts; the rest from one GET /v1/me/badge-counts
  // (the first one of a page load comes with /v1/me/bootstrap). The server leaves out (null) the numbers this
  // user may not see: sign-ups, locked accounts and profile changes for HR admins.
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [c, r] = await Promise.all([
        getMyBadgeCounts().catch(() => null),
        getMyRequestCounts().catch(() => null)
      ]);
      if (!alive) return;
      setPendingProfileCount(Number(c?.pendingProfileChanges) || 0);
      setPendingSignupCount(Number(c?.pendingSignups) || 0);
      // Employee Management: locked accounts (sign-ups are counted on Approvals)
      setPendingUmsCount(Number(c?.lockedAccounts) || 0);
      setBoardUnread(Number(c?.boardUnread) || 0);
      setBoardToConfirm(Number(c?.boardToConfirm) || 0);
      setPendingRequestCount(Number(r?.open) || 0);
    };
    const refresh = () => {
      invalidateBadgeCounts();
      return load();
    };
    load();
    // pages that change HR work (e.g. profile changes) ask for fresh numbers
    window.addEventListener('cohr:hr-badges', refresh);
    // a request was decided, cancelled or deleted
    window.addEventListener(APPROVAL_EVENT, refresh);
    setUmsPendingRefreshCallback(refresh);
    return () => {
      alive = false;
      window.removeEventListener('cohr:hr-badges', refresh);
      window.removeEventListener(APPROVAL_EVENT, refresh);
      setUmsPendingRefreshCallback(() => {});
    };
  }, []);

  if (!items?.length) {
    return null;
  }

  const showText = isMobileNav || !isMinimized;

  const isPathActive = (href: string) => {
    if (!href) return false;
    if (href === '/') return path === '/';
    return path === href || path.startsWith(`${href}/`);
  };

  // Waiting work shown next to a menu: a number, or a dot when only "something waits" is known.
  const badgeOf = (label: string): { count?: number; dot?: boolean } | null => {
    if (label === 'approvals') {
      // everything waiting for a decision, sign-ups included (HR)
      const n = pendingRequestCount + pendingProfileCount + pendingSignupCount;
      return n > 0 ? { count: n } : null;
    }
    // sign-up requests and locked accounts are handled on Employee Management → Accounts
    if (label === 'employees' && pendingUmsCount > 0)
      return { count: pendingUmsCount };
    if (label === 'profilechanges' && pendingProfileCount > 0)
      return { count: pendingProfileCount };
    // a number only for must-read posts I still have to confirm; just a dot for unread news
    if (label === 'board' && boardToConfirm > 0)
      return { count: boardToConfirm };
    if (label === 'board' && boardUnread > 0) return { dot: true };
    return null;
  };

  // Every kind of request to decide is one Approvals page (a tab per kind): one menu item
  // (requests: whoever has the leave or the overtime approval menu)
  const reviewMenus = APPROVAL_KINDS.flatMap((k) =>
    k.menu === 'employees'
      ? [] // sign-ups are a tab there, but Employee Management keeps its own menu item
      : [k.menu, ...(k.alsoMenus ?? [])]
  ).filter((m) => items.some((i) => i.label === m && i.href));
  const approvalsItem = reviewMenus.length
    ? {
        label: 'approvals',
        title: 'Approvals',
        href: APPROVAL_KINDS.find(
          (k) =>
            k.menu === reviewMenus[0] || k.alsoMenus?.includes(reviewMenus[0])
        )!.path
      }
    : null;
  // Everything I send (leave, overtime, HR forms) is one Request page: one menu item
  const myRequestsItem = {
    label: 'myRequests',
    title: 'My requests',
    href: '/requests'
  };
  const MY_REQUEST_PATHS = ['/requests'];
  const mergedIntoApprovals = (label: string) =>
    !!approvalsItem && reviewMenus.includes(label);
  const sections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.labels
      .flatMap((label) =>
        label === 'myRequests'
          ? [myRequestsItem]
          : mergedIntoApprovals(label)
          ? label === reviewMenus[0]
            ? [approvalsItem]
            : []
          : [items.find((i) => i.label === label && i.href)]
      )
      .filter(Boolean) as any[]
  }))
    // Platform comes first (NAV_SECTIONS order): a platform admin's main job is the companies
    .filter((section) => section.items.length > 0);

  return (
    <nav className="grid items-start" aria-label={t('nav.main')}>
      <TooltipProvider delayDuration={0}>
        {sections.map((section, sIndex) => (
          <div key={section.key} className={sIndex === 0 ? '' : 'mt-5'}>
            {showText ? (
              <p className="mb-1.5 px-3 text-xs font-semibold text-muted-foreground [&:lang(en)]:uppercase [&:lang(en)]:tracking-wide">
                {t(`nav.sec_${section.key}`)}
              </p>
            ) : (
              sIndex > 0 && <hr className="mx-3 mb-3 border-border" />
            )}
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const active =
                  item.label === 'approvals'
                    ? APPROVAL_PATHS.some(isPathActive)
                    : item.label === 'myRequests'
                    ? MY_REQUEST_PATHS.some(isPathActive)
                    : isPathActive(item.href);
                const Icon = NAV_ICONS[item.label] || Note;
                const badge = badgeOf(item.label);
                const title = navTitle(item);
                // One accessible name that says the count once: "Approvals, 1 waiting"
                const a11yName = badge?.count
                  ? t('nav.itemWaiting', { title, n: badge.count })
                  : badge?.dot
                  ? t('nav.itemUnread', { title })
                  : undefined;
                return (
                  <Tooltip key={item.label}>
                    <TooltipTrigger asChild>
                      <Link
                        href={item.disabled ? '/' : item.href}
                        aria-current={active ? 'page' : undefined}
                        aria-label={a11yName}
                        className={cn(
                          'group relative flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                          active
                            ? 'bg-primary-soft font-semibold text-primary-text'
                            : 'font-medium text-secondary-fg hover:bg-gray-100 hover:text-foreground dark:hover:bg-white/5',
                          !showText && 'justify-center px-0',
                          item.disabled && 'cursor-not-allowed opacity-60'
                        )}
                        onClick={() => {
                          if (setOpen) setOpen(false);
                        }}
                      >
                        {active && (
                          <span
                            aria-hidden
                            className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-primary"
                          />
                        )}
                        <span className="relative flex shrink-0">
                          <Icon
                            size={20}
                            variant={active ? 'Bold' : 'Linear'}
                            color="currentColor"
                          />
                          {!showText && badge && (
                            <span
                              aria-hidden
                              className={cn(
                                'absolute -right-1 -top-1 h-2 w-2 rounded-full ring-2 ring-background',
                                badge.count ? 'bg-destructive' : 'bg-primary'
                              )}
                            />
                          )}
                        </span>
                        {showText && (
                          <>
                            <span className="line-clamp-2 min-w-0 flex-1 leading-snug">
                              {title}
                            </span>
                            {badge && !badge.count && badge.dot && (
                              <UnreadDot className="ml-auto" />
                            )}
                            {badge && !!badge.count && (
                              <span aria-hidden className="ml-auto flex">
                                <CountBadge count={badge.count} />
                              </span>
                            )}
                          </>
                        )}
                      </Link>
                    </TooltipTrigger>
                    <TooltipContent
                      align="center"
                      side="right"
                      sideOffset={8}
                      className={showText ? 'hidden' : 'inline-block'}
                    >
                      {title}
                      {badge?.count ? ` (${badge.count})` : ''}
                    </TooltipContent>
                  </Tooltip>
                );
              })}
            </div>
          </div>
        ))}
      </TooltipProvider>
    </nav>
  );
}

/**
 * Sidebar sections, in this order: Platform (platform admins only), My workspace (my own work),
 * Requests & review (what I decide and my team's attendance), People (employee records) and
 * Administration (one Settings page). A section shows only when the user's role gives them at
 * least one of its menus. Labels and order only: which menus a user gets is decided elsewhere
 * (sidebar.tsx, useNavAccess) and is unchanged.
 */
const NAV_SECTIONS: { key: string; labels: string[] }[] = [
  { key: 'platform', labels: ['companies'] },
  {
    key: 'workspace',
    labels: [
      'summary',
      'calendar',
      'board',
      'attendance',
      'checkin',
      // My requests: leave, overtime and HR forms in one list
      'myRequests',
      'organization'
    ]
  },
  // requests waiting for a decision (merged into one Approvals item) and team attendance
  { key: 'review', labels: ['leavems', 'otms', 'profilechanges', 'attms'] },
  { key: 'people', labels: ['employees'] },
  // one Settings page: company profile, sign-in, roles, and leave / overtime / attendance operations
  { key: 'admin', labels: ['snp'] }
];

const NAV_ICONS: Record<string, any> = {
  summary: Element3,
  attendance: CalendarTick,
  checkin: ScanBarcode,
  policies: Book1,
  leave: DocumentText,
  myRequests: DocumentText,
  overtime: Timer1,
  calendar: Calendar2,
  board: Notepad2,
  organization: Hierarchy2,
  leavems: TaskSquare,
  approvals: TaskSquare,
  otms: Clock,
  attms: UserTick,
  employees: People,
  snp: Setting4,
  profilechanges: UserEdit,
  companies: Buildings2
};
