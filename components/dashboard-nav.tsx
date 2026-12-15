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
  setUmsPendingRefreshCallback,
  setLeavePendingRefreshCallback,
  setOvertimePendingRefreshCallback
} from '@/lib/deviceRefresh';
import {
  BadgeRanges,
  getMyBadgeCounts,
  invalidateBadgeCounts
} from '@/lib/api/badges';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from './ui/tooltip';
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
import {
  formatDateValueToYYYYMMDD,
  isValidDateRangeForApiCall
} from '@/lib/dateRangeUtils';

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
  const [pendingLeaveCount, setPendingLeaveCount] = useState(0);
  const [pendingOvertimeCount, setPendingOvertimeCount] = useState(0);
  const [pendingFormsCount, setPendingFormsCount] = useState(0);
  const [boardUnread, setBoardUnread] = useState(0);
  const [boardToConfirm, setBoardToConfirm] = useState(0);
  const { t } = useI18n();
  // Menu title in the chosen language (falls back to the English title).
  const navTitle = (item: any) => {
    const key = `nav.${item.label}`;
    const text = t(key);
    return text === key ? item.title : text;
  };

  // Every badge from one GET /v1/me/badge-counts (the first one of a page load comes with
  // /v1/me/bootstrap). The server leaves out (null) the numbers this user may not see: sign-ups,
  // locked accounts and profile changes for HR admins, leave / overtime for approvers.
  useEffect(() => {
    let alive = true;
    const load = async (ranges: Partial<BadgeRanges> = {}) => {
      try {
        const c = await getMyBadgeCounts(ranges);
        if (!alive) return;
        setPendingProfileCount(Number(c?.pendingProfileChanges) || 0);
        setPendingSignupCount(Number(c?.pendingSignups) || 0);
        // Employee Management: locked accounts (sign-ups are counted on Approvals)
        setPendingUmsCount(Number(c?.lockedAccounts) || 0);
        setPendingLeaveCount(Number(c?.pendingLeave) || 0);
        setPendingOvertimeCount(Number(c?.pendingOvertime) || 0);
        setPendingFormsCount(Number(c?.pendingForms) || 0);
        setBoardUnread(Number(c?.boardUnread) || 0);
        setBoardToConfirm(Number(c?.boardToConfirm) || 0);
      } catch {
        if (!alive) return;
        setPendingProfileCount(0);
        setPendingSignupCount(0);
        setPendingUmsCount(0);
        setPendingLeaveCount(0);
        setPendingOvertimeCount(0);
        setPendingFormsCount(0);
        setBoardUnread(0);
        setBoardToConfirm(0);
      }
    };
    // a list page may ask for its own date range (refreshLeavePendingCount(range))
    const rangeOf = (
      dateRange: { start: any; end: any } | undefined,
      kind: 'leave' | 'overtime'
    ): Partial<BadgeRanges> =>
      dateRange && isValidDateRangeForApiCall(dateRange)
        ? {
            [`${kind}StartDate`]: formatDateValueToYYYYMMDD(dateRange.start),
            [`${kind}EndDate`]: formatDateValueToYYYYMMDD(dateRange.end)
          }
        : {};
    const refresh = (ranges: Partial<BadgeRanges> = {}) => {
      invalidateBadgeCounts();
      return load(ranges);
    };
    load();
    const onHrChange = () => refresh();
    // pages that change HR work (e.g. profile changes) ask for fresh numbers
    window.addEventListener('cohr:hr-badges', onHrChange);
    // a leave or overtime request was handled (also fired by refreshLeave/OvertimePendingCount)
    window.addEventListener(APPROVAL_EVENT, onHrChange);
    setUmsPendingRefreshCallback(onHrChange);
    setLeavePendingRefreshCallback((range) => refresh(rangeOf(range, 'leave')));
    setOvertimePendingRefreshCallback((range) =>
      refresh(rangeOf(range, 'overtime'))
    );
    return () => {
      alive = false;
      window.removeEventListener('cohr:hr-badges', onHrChange);
      window.removeEventListener(APPROVAL_EVENT, onHrChange);
      setUmsPendingRefreshCallback(() => {});
      setLeavePendingRefreshCallback(() => {});
      setOvertimePendingRefreshCallback(() => {});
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
    if (label === 'leavems' && pendingLeaveCount > 0)
      return { count: pendingLeaveCount };
    if (label === 'otms' && pendingOvertimeCount > 0)
      return { count: pendingOvertimeCount };
    if (label === 'approvals') {
      // everything waiting for a decision, sign-ups included (HR)
      const n =
        pendingLeaveCount +
        pendingOvertimeCount +
        pendingFormsCount +
        pendingProfileCount +
        pendingSignupCount;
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
  const reviewMenus = APPROVAL_KINDS.filter((k) =>
    k.menu === 'employees'
      ? false // sign-ups are a tab there, but Employee Management keeps its own menu item
      : items.some((i) => i.label === k.menu && i.href)
  ).map((k) => k.menu);
  const approvalsItem = reviewMenus.length
    ? {
        label: 'approvals',
        title: 'Approvals',
        href: APPROVAL_KINDS.find((k) => k.menu === reviewMenus[0])!.path
      }
    : null;
  // My leave, my overtime and my request forms are one page with a tab each: one menu item
  const myRequestsItem = {
    label: 'myRequests',
    title: 'My requests',
    href: '/requests'
  };
  const MY_REQUEST_PATHS = ['/requests', '/summary/leave', '/summary/overtime'];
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
    .filter((section) => section.items.length > 0)
    // A platform admin's main job is the companies: their Platform section comes first
    .sort(
      (a, b) => Number(b.key === 'platform') - Number(a.key === 'platform')
    );

  return (
    <nav className="grid items-start" aria-label="Main">
      <TooltipProvider delayDuration={0}>
        {sections.map((section, sIndex) => (
          <div key={section.key} className={sIndex === 0 ? '' : 'mt-5'}>
            {showText ? (
              <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                {t(`nav.sec_${section.key}`)}
              </p>
            ) : (
              sIndex > 0 && <hr className="mx-3 mb-3 border-gray-200" />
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
                return (
                  <Tooltip key={item.label}>
                    <TooltipTrigger asChild>
                      <Link
                        href={item.disabled ? '/' : item.href}
                        aria-current={active ? 'page' : undefined}
                        className={cn(
                          'group relative flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] transition-colors',
                          active
                            ? 'bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                            : 'font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-white/5',
                          !showText && 'justify-center px-0',
                          item.disabled && 'cursor-not-allowed opacity-60'
                        )}
                        onClick={() => {
                          if (setOpen) setOpen(false);
                        }}
                      >
                        {active && (
                          <span className="absolute left-0 top-2 h-6 w-[3px] rounded-r-full bg-indigo-600" />
                        )}
                        <span className="relative flex shrink-0">
                          <Icon
                            size={20}
                            variant={active ? 'Bold' : 'Linear'}
                            color={active ? '#4F46E5' : 'currentColor'}
                          />
                          {!showText && badge && (
                            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500 ring-2 ring-background" />
                          )}
                        </span>
                        {showText && (
                          <>
                            <span className="truncate">{navTitle(item)}</span>
                            {badge && !badge.count && badge.dot && (
                              <span
                                className="ml-auto h-2 w-2 shrink-0 rounded-full bg-indigo-500"
                                aria-hidden
                              />
                            )}
                            {badge && !!badge.count && (
                              <span className="ml-auto inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-semibold text-white">
                                {badge.count && badge.count > 99
                                  ? '99+'
                                  : badge.count}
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
                      {navTitle(item)}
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
 * Sidebar sections, in the order a user meets them: their own work, what they approve, the
 * people they manage, the company's setup, and the platform. A section shows only when the
 * user's role gives them at least one of its menus.
 */
const NAV_SECTIONS: { key: string; labels: string[] }[] = [
  {
    key: 'workspace',
    labels: [
      'summary',
      'calendar',
      'board',
      'attendance',
      'checkin',
      // leave, overtime and request forms (Leave | Overtime | Forms tabs)
      'myRequests',
      'organization',
      'policies'
    ]
  },
  // requests waiting for a decision
  { key: 'approvals', labels: ['leavems', 'otms', 'profilechanges', 'attms'] },
  { key: 'people', labels: ['employees'] },
  // one Settings page: company profile, sign-in, roles, and leave / overtime / attendance operations
  { key: 'company', labels: ['snp'] },
  { key: 'platform', labels: ['companies'] }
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
