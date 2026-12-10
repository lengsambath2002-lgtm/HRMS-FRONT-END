'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Dispatch, SetStateAction, useEffect, useState } from 'react';
import { useSidebar } from '@/hooks/useSidebar';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import Image from 'next/image';
import { fetchDeviceApprovals } from '@/backend/deviceManage';
import {
  setDevicePendingRefreshCallback,
  setUmsPendingRefreshCallback,
  setLeavePendingRefreshCallback,
  setOvertimePendingRefreshCallback
} from '@/lib/deviceRefresh';
import { getListUsers } from '@/backend/ihttp';
import { getLockAccount } from '@/backend/BizWeb/signin';
import { leaveManagementList } from '@/backend/leaveManage';
import { allOverTimeRuquest } from '@/backend/overTime';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import { getAssetPath } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from './ui/tooltip';
import {
  Clock,
  UserSquare,
  DocumentCloud,
  Note,
  VideoTime,
  UserMinus,
  Setting4,
  TimerStart,
  Profile2User,
  Warning2,
  Calendar2,
  People,
  ShieldTick,
  Hierarchy2,
  Buildings2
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
        const response = await fetchDeviceApprovals();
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
    setDevicePendingRefreshCallback(checkPendingDevices);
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
        const response = await getListUsers();
        const pendingUsers =
          response?.data?.payload?.filter((user: any) => user.isUsed === 'N') ||
          [];
        // Also check for locked accounts
        let lockedCount = 0;
        try {
          const appID = '666121c2bf39f079789ff754';
          const useInttId = 'UTLZ_590';
          const resLocked = await getLockAccount(appID, useInttId);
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
    setUmsPendingRefreshCallback(checkPendingUms);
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
            size: 50, // Large size to get all pending requests
            sort: 'DESC'
          }
        };

        const response: any = await leaveManagementList(request);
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
    setLeavePendingRefreshCallback(checkPendingLeaves);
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
            size: 1000, // Large size to get all pending requests
            sort: 'DESC'
          }
        };

        const response: any = await allOverTimeRuquest(request);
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
    setOvertimePendingRefreshCallback(checkPendingOvertime);
    return () => {
      setOvertimePendingRefreshCallback(() => {});
    };
  }, [userRoles]);

  if (!items?.length) {
    return null;
  }

  const group1Titles = [
    'Summary',
    'Attendance',
    'Leave',
    'Overtime',
    'Holiday',
    'Organization'
    // 'Calendar Department'
  ];
  const g2Label = [
    'leavems',
    'otms',
    'attms',
    'ums',
    'devicems',
    'leavebalances',
    'snp',
    'sdw',
    'employees',
    'roles',
    'companies'
  ];
  const g3Label = ['schedule'];
  const group1Items = items.filter((item) => group1Titles.includes(item.title));
  const group2Items = items.filter((item) => g2Label.includes(item.label));
  const group2AdminCoreLabels = [
    'employees',
    'ums',
    'roles',
    'devicems',
    'companies'
  ];
  const group2AdminCoreItems = group2Items.filter((item) =>
    group2AdminCoreLabels.includes(item.label)
  );
  const group2OtherItems = group2Items.filter(
    (item) => !group2AdminCoreLabels.includes(item.label)
  );
  const group3Items = items.filter((item) => g3Label.includes(item.label));

  const isPathActive = (href: string) => {
    if (!href) return false;
    return path === href || path.startsWith(`${href}/`);
  };

  return (
    <nav className="grid items-start">
      <TooltipProvider>
        <div>
          {group1Items.map(
            (item, index) =>
              item.href && (
                <Tooltip key={index}>
                  <TooltipTrigger asChild>
                    <Link
                      href={item.disabled ? '/' : item.href}
                      className={`${cn(
                        'flex items-center gap-4 overflow-hidden rounded-md py-3 text-[13px] font-semibold hover:bg-[#E5F2FF] hover:text-accent-foreground dark:hover:bg-accent',
                        isPathActive(item.href)
                          ? 'bg-[#E5F2FF] dark:bg-accent'
                          : 'transparent',
                        item.disabled && 'cursor-not-allowed opacity-80'
                      )}`}
                      onClick={() => {
                        if (setOpen) setOpen(false);
                      }}
                    >
                      {item.label === 'summary' && (
                        <Note
                          variant="Bold"
                          size="18"
                          color="#596AF4"
                          className="ml-4"
                        />
                      )}
                      {item.label === 'attendance' && (
                        <UserSquare
                          variant="Bold"
                          size="18"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {item.label === 'leave' && (
                        <DocumentCloud
                          size="18"
                          variant="Bold"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {item.label === 'overtime' && (
                        <VideoTime
                          variant="Bold"
                          size="18"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {item.label === 'khmerholiday' && (
                        <Calendar2
                          variant="Bold"
                          size="18"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {item.label === 'organization' && (
                        <Hierarchy2
                          size="20"
                          variant="Bold"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {item.label === 'calendardep' && (
                        <Note
                          variant="Bold"
                          size="18"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {isMobileNav || (!isMinimized && !isMobileNav) ? (
                        <span className="mr-2 truncate">
                          {[
                            'summary',
                            'attendance',
                            'leave',
                            'overtime',
                            'calendardep',
                            'khmerholiday',
                            'organization'
                          ].includes(item.label)
                            ? navTitle(item)
                            : ''}
                        </span>
                      ) : null}
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent
                    align="center"
                    side="right"
                    sideOffset={8}
                    className={!isMinimized ? 'hidden' : 'inline-block'}
                  >
                    {navTitle(item)}
                  </TooltipContent>
                </Tooltip>
              )
          )}
        </div>

        <div className="mb-4 mt-4 flex items-center justify-center">
          {isMobileNav || (!isMinimized && !isMobileNav) ? (
            <div className="flex w-full flex-row items-center ">
              <hr className="flex-grow" />
              {/* <span className="mx-2 truncate text-[14px] font-semibold">
                Admin
              </span> */}
              <hr className="flex-grow" />
            </div>
          ) : null}
        </div>

        <div>
          {group2OtherItems.map(
            (item, index) =>
              item.href && (
                <Tooltip key={index}>
                  <TooltipTrigger asChild>
                    <Link
                      href={item.disabled ? '/' : item.href}
                      className={`${cn(
                        'flex items-center gap-4 overflow-hidden rounded-md py-3 text-[13px] font-semibold hover:bg-[#E5F2FF] hover:text-accent-foreground dark:hover:bg-accent',
                        isPathActive(item.href)
                          ? 'bg-[#E5F2FF] dark:bg-accent'
                          : 'transparent',
                        item.disabled && 'cursor-not-allowed opacity-80'
                      )}`}
                      onClick={() => {
                        if (setOpen) setOpen(false);
                      }}
                    >
                      {item.label === 'leavems' && (
                        <UserMinus
                          variant="Bold"
                          size="18"
                          color="#596AF4"
                          className="ml-4"
                        />
                      )}
                      {item.label === 'sdw' && (
                        <UserSquare
                          variant="Bold"
                          size="18"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {item.label === 'otms' && (
                        <Clock
                          variant="Bold"
                          size="18"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {item.label === 'attms' && (
                        // <Note
                        //   size="18"
                        //   variant="Bold"
                        //   className="ml-4"
                        //   color="#596AF4"
                        // />
                        <Image
                          src={getAssetPath('/svg/attms.svg')}
                          alt="Attendance"
                          className="ml-4"
                          width={20}
                          height={20}
                        />
                      )}
                      {item.label === 'leavebalances' && (
                        <UserMinus
                          variant="Bold"
                          size="18"
                          color="#596AF4"
                          className="ml-4"
                        />
                      )}
                      {item.label === 'snp' && (
                        <Setting4
                          size="18"
                          variant="Bold"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {isMobileNav || (!isMinimized && !isMobileNav) ? (
                        <div className="mr-2 flex items-center gap-2">
                          <span className="truncate">{navTitle(item)}</span>
                          {item.label === 'leavems' &&
                            leaveCountLoaded &&
                            pendingLeaveCount > 0 && (
                              // <span className="flex h-2 w-2 items-center justify-center rounded-full bg-red-600 text-xs text-white"></span>
                              <p className="text-xs text-red-600">
                                {pendingLeaveCount}+
                              </p>
                            )}
                          {item.label === 'otms' &&
                            overtimeCountLoaded &&
                            pendingOvertimeCount > 0 && (
                              <p className="text-xs text-red-600">
                                {pendingOvertimeCount}+
                              </p>
                            )}
                        </div>
                      ) : null}
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent
                    align="center"
                    side="right"
                    sideOffset={8}
                    className={!isMinimized ? 'hidden' : 'inline-block'}
                  >
                    {navTitle(item)}
                  </TooltipContent>
                </Tooltip>
              )
          )}
        </div>

        {group2AdminCoreItems.length > 0 && (
          <div className="mb-4 mt-4 flex items-center justify-center">
            {isMobileNav || (!isMinimized && !isMobileNav) ? (
              <div className="flex w-full flex-row items-center">
                <hr className="flex-grow" />
                <span className="mx-2 truncate text-[14px] font-semibold text-gray-500">
                  {t('nav.admin')}
                </span>
                <hr className="flex-grow" />
              </div>
            ) : null}
          </div>
        )}

        <div>
          {group2AdminCoreItems.map(
            (item, index) =>
              item.href && (
                <Tooltip key={index}>
                  <TooltipTrigger asChild>
                    <Link
                      href={item.disabled ? '/' : item.href}
                      className={`${cn(
                        'flex items-center gap-4 overflow-hidden rounded-md py-3 text-[13px] font-semibold hover:bg-[#E5F2FF] hover:text-accent-foreground dark:hover:bg-accent',
                        isPathActive(item.href)
                          ? 'bg-[#E5F2FF] dark:bg-accent'
                          : 'transparent',
                        item.disabled && 'cursor-not-allowed opacity-80'
                      )}`}
                      onClick={() => {
                        if (setOpen) setOpen(false);
                      }}
                    >
                      {item.label === 'employees' && (
                        <People
                          size="20"
                          variant="Bold"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {item.label === 'roles' && (
                        <ShieldTick
                          size="20"
                          variant="Bold"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {item.label === 'companies' && (
                        <Buildings2
                          size="20"
                          variant="Bold"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {item.label === 'ums' && (
                        <Profile2User
                          size="20"
                          variant="Bold"
                          className="ml-4"
                          color="#596AF4"
                        />
                      )}
                      {item.label === 'devicems' && (
                        <Image
                          src={getAssetPath('/svg/device.svg')}
                          alt="Device"
                          className="ml-4"
                          width={20}
                          height={20}
                        />
                      )}
                      {isMobileNav || (!isMinimized && !isMobileNav) ? (
                        <div className="mr-2 flex items-center gap-2">
                          <span className="truncate">{navTitle(item)}</span>
                          {item.label === 'devicems' &&
                            deviceCountLoaded &&
                            pendingDeviceCount > 0 && (
                              <span className="flex h-2 w-2 items-center justify-center rounded-full bg-red-600 text-xs text-white"></span>
                            )}
                          {item.label === 'ums' &&
                            umsCountLoaded &&
                            pendingUmsCount > 0 && (
                              <span className="flex h-2 w-2 items-center justify-center rounded-full bg-red-600 text-xs text-white"></span>
                            )}
                        </div>
                      ) : null}
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent
                    align="center"
                    side="right"
                    sideOffset={8}
                    className={!isMinimized ? 'hidden' : 'inline-block'}
                  >
                    {navTitle(item)}
                  </TooltipContent>
                </Tooltip>
              )
          )}
        </div>

        <div className="mb-4 mt-4 flex items-center justify-center">
          {isMobileNav || (!isMinimized && !isMobileNav) ? (
            <div className="flex w-full flex-row items-center">
              {/* <hr className="flex-grow" />
              <span className="mx-2 truncate text-[14px] font-semibold">
                Advanced Feature
              </span> */}
              {/* <hr className="flex-grow" /> */}
            </div>
          ) : null}
        </div>

        <div>
          {group3Items.map(
            (item, index) =>
              item.href && (
                <Tooltip key={index}>
                  <TooltipTrigger asChild>
                    <Link
                      href={item.disabled ? '/' : item.href}
                      className={`${cn(
                        'flex items-center gap-4 overflow-hidden rounded-md py-3 text-[13px] font-semibold hover:bg-accent hover:text-accent-foreground',
                        isPathActive(item.href) ? 'bg-accent' : 'transparent',
                        item.disabled && 'cursor-not-allowed opacity-80'
                      )}`}
                      onClick={() => {
                        if (setOpen) setOpen(false);
                      }}
                    >
                      {item.label === 'schedule' && (
                        <TimerStart
                          variant="Bold"
                          size="18"
                          color="#596AF4"
                          className="ml-4"
                        />
                      )}
                      {isMobileNav || (!isMinimized && !isMobileNav) ? (
                        <span className="mr-2 truncate">{navTitle(item)}</span>
                      ) : null}
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent
                    align="center"
                    side="right"
                    sideOffset={8}
                    className={!isMinimized ? 'hidden' : 'inline-block'}
                  >
                    {navTitle(item)}
                  </TooltipContent>
                </Tooltip>
              )
          )}
        </div>
      </TooltipProvider>
    </nav>
  );
}
