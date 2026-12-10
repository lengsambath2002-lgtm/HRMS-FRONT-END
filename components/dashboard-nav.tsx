'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Dispatch, SetStateAction, useEffect, useState } from 'react';
import { useSidebar } from '@/hooks/useSidebar';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { fetchDeviceApprovals } from '@/backend/deviceManage';
import {
  setDevicePendingRefreshCallback,
  setUmsPendingRefreshCallback,
  setLeavePendingRefreshCallback,
  setOvertimePendingRefreshCallback
} from '@/lib/deviceRefresh';
import { getListUsers } from '@/backend/ihttp';
import { getLockAccount } from '@/backend/auth/signin';
import { sharedRequest, invalidateShared } from '@/lib/sharedRequest';
import { leaveManagementList } from '@/backend/leaveManage';
import { allOverTimeRuquest } from '@/backend/overTime';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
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
  Hierarchy2,
  Note,
  TaskSquare,
  Clock,
  UserTick,
  People,
  Profile2User,
  CalendarEdit,
  Wallet3,
  ShieldTick,
  Setting4,
  Mobile,
  Buildings2,
  TimerStart,
  Briefcase,
  TimerPause,
  WatchStatus,
  ScanBarcode,
  Book1
} from 'iconsax-react';
import { DateValue, parseAbsoluteToLocal } from '@internationalized/date';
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
  const [pendingDeviceCount, setPendingDeviceCount] = useState(0);
  const [pendingUmsCount, setPendingUmsCount] = useState(0);
  const [pendingLeaveCount, setPendingLeaveCount] = useState(0);
  const [pendingOvertimeCount, setPendingOvertimeCount] = useState(0);
  const [deviceCountLoaded, setDeviceCountLoaded] = useState(false);
  const [umsCountLoaded, setUmsCountLoaded] = useState(false);
  const [leaveCountLoaded, setLeaveCountLoaded] = useState(false);
  const [overtimeCountLoaded, setOvertimeCountLoaded] = useState(false);
  const userRoles = useSelector((state: RootState) => state.usersLMS.userRole);
  const { t } = useI18n();
  // Menu title in the chosen language (falls back to the English title).
  const navTitle = (item: any) => {
    const key = `nav.${item.label}`;
    const text = t(key);
    return text === key ? item.title : text;
  };

  // Check for pending device approvals (only for admin users)
  useEffect(() => {
    const checkPendingDevices = async () => {
      // Only fetch device approvals if user has admin role
      const isAdmin = userRoles && userRoles.includes('HR_ADMIN');
      if (!isAdmin) {
        setPendingDeviceCount(0);
        return;
      }

      try {
        const response = await sharedRequest('badge:devices', () =>
          fetchDeviceApprovals()
        );
        const count = response?.data?.payload?.length || 0;
        setPendingDeviceCount(count);
        setDeviceCountLoaded(true);
      } catch (error) {
        setPendingDeviceCount(0);
        setDeviceCountLoaded(true);
      }
    };
    checkPendingDevices();
    // Register the refresh callback
    setDevicePendingRefreshCallback((...args: any[]) => {
      invalidateShared('badge:devices');
      return (checkPendingDevices as any)(...args);
    });
    return () => {
      setDevicePendingRefreshCallback(() => {});
    };
  }, []);

  // Check for pending UMS requests (only for admin users)
  useEffect(() => {
    const checkPendingUms = async () => {
      // Only fetch UMS requests if user has admin role
      const isAdmin = userRoles && userRoles.includes('HR_ADMIN');
      if (!isAdmin) {
        setPendingUmsCount(0);
        return;
      }

      try {
        const response: any = await sharedRequest('badge:users', () =>
          getListUsers()
        );
        const pendingUsers =
          response?.data?.payload?.filter((user: any) => user.isUsed === 'N') ||
          [];
        // Also check for locked accounts
        let lockedCount = 0;
        try {
          const resLocked: any = await sharedRequest('badge:locked', () =>
            getLockAccount()
          );
          const payload = resLocked?.data?.payload || [];
          lockedCount = payload.filter((entry: any) => {
            const count =
              entry?.count ??
              entry?.lockCount ??
              entry?.attempts ??
              entry?.value;
            return count && count > 0;
          }).length;
        } catch (lockError) {
          lockedCount = 0;
        }
        const totalPendingCount = pendingUsers.length + lockedCount;
        setPendingUmsCount(totalPendingCount);
        setUmsCountLoaded(true);
      } catch (error) {
        setPendingUmsCount(0);
        setUmsCountLoaded(true);
      }
    };
    checkPendingUms();
    // Register the refresh callback
    setUmsPendingRefreshCallback(() => {
      invalidateShared('badge:users');
      invalidateShared('badge:locked');
      return checkPendingUms();
    });
    return () => {
      setUmsPendingRefreshCallback(() => {});
    };
  }, []);

  // Check for pending leave requests (only for admin users)
  useEffect(() => {
    const checkPendingLeaves = async (dateRange?: { start: any; end: any }) => {
      // Only fetch leave requests if user has admin role
      const isAdmin =
        userRoles.includes('MANAGER_ADMIN') || userRoles.includes('HR_ADMIN');
      if (!isAdmin) {
        setPendingLeaveCount(0);
        setLeaveCountLoaded(true);
        return;
      }

      try {
        const formatDate = (date: DateValue): string => {
          const year = date.year;
          const month = String(date.month).padStart(2, '0'); // Month is 0-indexed
          const day = String(date.day).padStart(2, '0');
          return `${year}-${month}-${day}`;
        };

        let startDate: string;
        let endDate: string;

        // Use provided date range if available, otherwise use default (1 month before to 1 month after)
        if (dateRange && isValidDateRangeForApiCall(dateRange)) {
          startDate = formatDateValueToYYYYMMDD(dateRange.start);
          endDate = formatDateValueToYYYYMMDD(dateRange.end);
        } else {
          // Get date range: 1 month before the current date
          const getCurrentDateValue = (): DateValue => {
            const now = new Date();
            now.setMonth(now.getMonth() + 1);
            const isoString = now.toISOString().split('T')[0]; // Format as YYYY-MM-DD
            return parseAbsoluteToLocal(`${isoString}T00:00:00Z`);
          };
          const getOneMonthBeforeCurrentDate = (): DateValue => {
            const date = new Date();
            date.setMonth(date.getMonth() - 1);
            const isoString = date.toISOString().split('T')[0]; // Format as YYYY-MM-DD
            return parseAbsoluteToLocal(`${isoString}T00:00:00Z`);
          };

          startDate = formatDate(getOneMonthBeforeCurrentDate());
          endDate = formatDate(getCurrentDateValue());
        }

        const request = {
          startDate,
          endDate,
          pageable: {
            page: 0,
            size: 1, // only total_count is used (counted over the whole range on the server)
            sort: 'DESC'
          }
        };

        const response: any = await sharedRequest(
          `badge:leave:${startDate}:${endDate}`,
          () => leaveManagementList(request)
        );
        const leaveRequests = response?.data?.payload?.data || [];
        // Filter for PENDING or REQUEST status (case-insensitive check)
        const pendingLeaves = response?.data?.payload?.total_count || 0;
        // Ensure we're only counting leave requests, not overtime requests
        const count = pendingLeaves;
        setPendingLeaveCount(count);
        setLeaveCountLoaded(true);
      } catch (error) {
        setPendingLeaveCount(0);
        setLeaveCountLoaded(true);
      }
    };
    checkPendingLeaves();
    // Register the refresh callback
    setLeavePendingRefreshCallback((...args: any[]) => {
      invalidateShared('badge:leave');
      return (checkPendingLeaves as any)(...args);
    });
    return () => {
      setLeavePendingRefreshCallback(() => {});
    };
  }, [userRoles]);

  // Check for pending overtime requests (only for admin users)
  useEffect(() => {
    const checkPendingOvertime = async (dateRange?: {
      start: any;
      end: any;
    }) => {
      // Only fetch overtime requests if user has admin role
      const isAdmin =
        userRoles.includes('MANAGER_ADMIN') || userRoles.includes('HR_ADMIN');
      if (!isAdmin) {
        setPendingOvertimeCount(0);
        setOvertimeCountLoaded(true);
        return;
      }

      try {
        const formatDate = (date: DateValue): string => {
          const year = date.year;
          const month = String(date.month).padStart(2, '0'); // Month is 0-indexed
          const day = String(date.day).padStart(2, '0');
          return `${year}-${month}-${day}`;
        };

        let startDate: string;
        let endDate: string;

        // Use provided date range if available, otherwise use default (1 month before to current date)
        if (dateRange && isValidDateRangeForApiCall(dateRange)) {
          startDate = formatDateValueToYYYYMMDD(dateRange.start);
          endDate = formatDateValueToYYYYMMDD(dateRange.end);
        } else {
          // Get date range: 1 month before to current date (matching otms page)
          const getCurrentDateValue = (): DateValue => {
            const now = new Date();
            const isoString = now.toISOString().split('T')[0]; // Format as YYYY-MM-DD
            return parseAbsoluteToLocal(`${isoString}T00:00:00Z`);
          };
          const getOneMonthBeforeCurrentDate = (): DateValue => {
            const date = new Date();
            date.setMonth(date.getMonth() - 1);
            const isoString = date.toISOString().split('T')[0]; // Format as YYYY-MM-DD
            return parseAbsoluteToLocal(`${isoString}T00:00:00Z`);
          };

          startDate = formatDate(getOneMonthBeforeCurrentDate());
          endDate = formatDate(getCurrentDateValue());
        }

        const request = {
          startDate,
          endDate,
          pageable: {
            page: 0,
            size: 1, // only total_count is used (counted over the whole range on the server)
            sort: 'DESC'
          }
        };

        const response: any = await sharedRequest(
          `badge:ot:${startDate}:${endDate}`,
          () => allOverTimeRuquest(request)
        );
        const overtimeRequests = response?.data?.payload?.data || [];
        const pendingOvertime = response?.data?.payload?.total_count || 0;
        const count = pendingOvertime;
        setPendingOvertimeCount(count);
        setOvertimeCountLoaded(true);
      } catch (error) {
        setPendingOvertimeCount(0);
        setOvertimeCountLoaded(true);
      }
    };
    checkPendingOvertime();
    // Register the refresh callback
    setOvertimePendingRefreshCallback((...args: any[]) => {
      invalidateShared('badge:ot');
      return (checkPendingOvertime as any)(...args);
    });
    return () => {
      setOvertimePendingRefreshCallback(() => {});
    };
  }, [userRoles]);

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
    if (label === 'leavems' && leaveCountLoaded && pendingLeaveCount > 0)
      return { count: pendingLeaveCount };
    if (label === 'otms' && overtimeCountLoaded && pendingOvertimeCount > 0)
      return { count: pendingOvertimeCount };
    // sign-up requests and locked accounts are handled on Employee Management → Accounts
    if (label === 'employees' && umsCountLoaded && pendingUmsCount > 0)
      return { count: pendingUmsCount };
    if (label === 'devicems' && deviceCountLoaded && pendingDeviceCount > 0)
      return { count: pendingDeviceCount };
    return null;
  };

  const sections = NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.labels
      .map((label) => items.find((i) => i.label === label && i.href))
      .filter(Boolean) as any[]
  })).filter((section) => section.items.length > 0);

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
                const active = isPathActive(item.href);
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
                            {badge && (
                              <span className="ml-auto inline-flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full bg-red-500 px-1.5 text-[10px] font-semibold text-white">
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
      'attendance',
      'checkin',
      'leave',
      'overtime',
      'organization',
      'policies'
    ]
  },
  // requests waiting for a decision, device sign-ins included
  { key: 'approvals', labels: ['leavems', 'otms', 'attms', 'devicems'] },
  { key: 'people', labels: ['employees', 'ums'] },
  // one Settings page: company profile, sign-in, roles, and leave / overtime / attendance operations
  { key: 'company', labels: ['snp', 'schedule'] },
  { key: 'platform', labels: ['companies'] }
];

const NAV_ICONS: Record<string, any> = {
  summary: Element3,
  attendance: CalendarTick,
  checkin: ScanBarcode,
  policies: Book1,
  leave: DocumentText,
  overtime: Timer1,
  calendar: Calendar2,
  leaveops: Briefcase,
  overtimeops: TimerPause,
  attendanceops: WatchStatus,
  organization: Hierarchy2,
  calendardep: Note,
  leavems: TaskSquare,
  otms: Clock,
  attms: UserTick,
  employees: People,
  ums: Profile2User,
  sdw: CalendarEdit,
  leavebalances: Wallet3,
  roles: ShieldTick,
  snp: Setting4,
  devicems: Mobile,
  schedule: TimerStart,
  companies: Buildings2
};
