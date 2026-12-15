'use client';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { calendarOfDepartment } from '@/features/leave/api/leave';
import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import type { Preload } from '@/lib/preload';
import { DateRangePicker, Select, SelectItem } from '@nextui-org/react';
import {
  format,
  startOfWeek,
  subWeeks,
  startOfDay,
  endOfDay,
  addDays
} from 'date-fns';
import React from 'react';
import { Pagination } from '@/components/pagination/Pagination';
import { useUserSession } from '@/features/auth/api/UserSession';
import { DateValue, parseDate } from '@internationalized/date';
import { RangeValue } from '@react-types/shared';
import Image from 'next/image';
import no_data from '@/public/no_data.svg';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';
interface LeaveItem {
  user: {
    fullName: string;
    department: {
      name: string;
    };
  };
  startDate: string;
  endDate: string;
  status: string;
  leaveTypeId?: string;
  leaveTypeName?: string;
  startShift?: string;
  endShift?: string;
  workDayFraction?: number;
  reason?: string;
}

const formatDate = (dateString: string) => {
  if (!dateString) return '-';
  try {
    return format(new Date(dateString), 'MMM dd, yyyy');
  } catch {
    return dateString;
  }
};

const formatDateShort = (dateString: string) => {
  if (!dateString) return '-';
  try {
    return format(new Date(dateString), 'yyyy-MM-dd');
  } catch {
    return dateString;
  }
};

const formatShift = (shift?: string) => {
  if (!shift) return '';
  const s = shift.toUpperCase();
  if (s === 'MORNING') return 'AM';
  if (s === 'EVENING') return 'PM';
  return shift;
};

type DateFilterType = 'today' | 'thisWeek' | 'lastWeek' | 'manual';
export default function CalendarListComponent({
  preload
}: {
  /** today's team leave from the dashboard's GET /v1/me/home (first load only) */
  preload?: Preload<LeaveItem[]>;
} = {}) {
  const { t } = useI18n();
  const [leaveList, setLeaveList] = useState<LeaveItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /* pagination */
  const [rowsPerPage, setRowsPerPage] = React.useState(10);
  const [page, setPage] = useState(1);
  const totalRecords = leaveList.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / rowsPerPage));
  const currentPage = Math.min(page, totalPages);
  const { userSessionCustom } = useUserSession();
  const dvsn_CD = userSessionCustom?.dvsn_NM;

  /* date filter state */
  const [dateFilter, setDateFilter] = useState<DateFilterType>('today');
  const [manualDateRange, setManualDateRange] = useState<
    { from: Date; to: Date } | undefined
  >();
  const previousParamsRef = useRef<{
    dateFilter: DateFilterType;
    manualDateRange?: { from: Date; to: Date };
    dvsn_CD?: string;
  } | null>(null);
  // Convert Date to DateValue for NextUI DateRangePicker (using local date)
  const dateToDateValue = (date: Date): DateValue => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0'); // getMonth() returns 0-11
    const day = String(date.getDate()).padStart(2, '0');
    // Use parseDate with local date string to avoid timezone issues
    return parseDate(`${year}-${month}-${day}`);
  };

  // Convert DateValue to Date
  const dateValueToDate = (dateValue: DateValue): Date => {
    const year = dateValue.year;
    const month = dateValue.month - 1; // Date month is 0-11
    const day = dateValue.day;
    return new Date(year, month, day);
  };

  // Initialize dateValue state for NextUI DateRangePicker
  const [dateValue, setDateValue] = useState<RangeValue<DateValue> | undefined>(
    () => {
      const now = new Date();
      const today = startOfDay(now);
      return {
        start: dateToDateValue(today),
        end: dateToDateValue(today)
      };
    }
  );

  // Handle manual date range change from NextUI DateRangePicker
  const handleDateRangeChange = useCallback(
    (newRange: RangeValue<DateValue> | null) => {
      if (newRange?.start && newRange?.end) {
        const fromDate = dateValueToDate(newRange.start);
        const toDate = dateValueToDate(newRange.end);

        setDateValue(newRange || undefined);
        setManualDateRange({
          from: startOfDay(fromDate),
          to: endOfDay(toDate)
        });
        setDateFilter('manual');
        setPage(1); // Reset to first page when date changes
      }
    },
    []
  );

  // Handle date filter change
  const handleFilterChange = useCallback((filter: DateFilterType) => {
    setDateFilter(filter);
    setPage(1); // Reset to first page when filter changes

    // Update dateValue to display in DateRangePicker
    if (filter !== 'manual') {
      const now = new Date();
      let startDate: Date;
      let endDate: Date;

      switch (filter) {
        case 'today':
          startDate = startOfDay(now);
          endDate = endOfDay(now);
          break;
        case 'thisWeek':
          const thisWeekMonday = startOfWeek(now, { weekStartsOn: 1 });
          const thisWeekFriday = addDays(thisWeekMonday, 4);
          startDate = startOfDay(thisWeekMonday);
          endDate = endOfDay(thisWeekFriday);
          break;
        case 'lastWeek':
          const lastWeekMonday = startOfWeek(subWeeks(now, 1), {
            weekStartsOn: 1
          });
          const lastWeekFriday = addDays(lastWeekMonday, 4);
          startDate = startOfDay(lastWeekMonday);
          endDate = endOfDay(lastWeekFriday);
          break;
        default:
          startDate = startOfDay(now);
          endDate = endOfDay(now);
      }

      setDateValue({
        start: dateToDateValue(startDate),
        end: dateToDateValue(endDate)
      });
    }
  }, []);

  /* Fetch leave list */
  const preloadUsed = useRef(false);
  useEffect(() => {
    // The dashboard loads today's list with its other data: use it for the first, "today" view
    if (preload && !preloadUsed.current) {
      if (!preload.ready) return; // the page is still loading it
      preloadUsed.current = true;
      if (Array.isArray(preload.value) && dateFilter === 'today') {
        setLeaveList(preload.value);
        setIsLoading(false);
        previousParamsRef.current = { dateFilter, manualDateRange, dvsn_CD };
        return;
      }
    }
    // Skip if dvsn_CD is not available yet (initial mount)
    if (!dvsn_CD || (dateFilter === 'manual' && !manualDateRange)) return;

    const prevParams = previousParamsRef.current;
    if (prevParams) {
      if (
        prevParams.dateFilter === dateFilter &&
        prevParams.dvsn_CD === dvsn_CD &&
        (dateFilter !== 'manual' ||
          (prevParams.manualDateRange?.from.getTime() ===
            manualDateRange?.from.getTime() &&
            prevParams.manualDateRange?.to.getTime() ===
              manualDateRange?.to.getTime()))
      ) {
        return; // Skip fetch if parameters haven't changed
      }
    }

    // Calculate date range based on filter type
    const getDateRange = (): { startDate: Date; endDate: Date } => {
      const now = new Date();

      switch (dateFilter) {
        case 'today':
          return {
            startDate: startOfDay(now),
            endDate: endOfDay(now)
          };
        case 'thisWeek':
          const thisWeekMonday = startOfWeek(now, { weekStartsOn: 1 }); // Monday
          const thisWeekFriday = addDays(thisWeekMonday, 4); // Friday (Monday + 4 days)
          return {
            startDate: startOfDay(thisWeekMonday),
            endDate: endOfDay(thisWeekFriday)
          };
        case 'lastWeek':
          const lastWeekMonday = startOfWeek(subWeeks(now, 1), {
            weekStartsOn: 1
          }); // Monday of last week
          const lastWeekFriday = addDays(lastWeekMonday, 4); // Friday of last week (Monday + 4 days)
          return {
            startDate: startOfDay(lastWeekMonday),
            endDate: endOfDay(lastWeekFriday)
          };
        case 'manual':
          if (manualDateRange) {
            return {
              startDate: startOfDay(manualDateRange.from),
              endDate: endOfDay(manualDateRange.to)
            };
          }
          // Fallback to today if no manual date selected
          return {
            startDate: startOfDay(now),
            endDate: endOfDay(now)
          };
        default:
          return {
            startDate: startOfDay(now),
            endDate: endOfDay(now)
          };
      }
    };

    const fetchTeamCalendar = async () => {
      try {
        setIsLoading(true);
        setError(null);

        const dateRange = getDateRange();

        const request = {
          startDate: format(dateRange.startDate, 'yyyy-MM-dd'),
          endDate: format(dateRange.endDate, 'yyyy-MM-dd'),
          dvsn_CD: dvsn_CD
        };

        const response = await calendarOfDepartment(request);
        const leaveData = response?.data?.payload || [];
        setLeaveList(leaveData);

        // Update ref with current params after successful fetch
        previousParamsRef.current = {
          dateFilter,
          manualDateRange,
          dvsn_CD
        };
      } catch (err: any) {
        setError(err?.message || 'Failed to fetch calendar list');
        console.error('Error fetching calendar:', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchTeamCalendar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateFilter, manualDateRange, dvsn_CD, preload?.ready]);
  /* pagination */
  const paginatedLeaves = leaveList.slice(
    (currentPage - 1) * rowsPerPage,
    currentPage * rowsPerPage
  );

  // Handle selected Items per page of LeaveBalance
  const handleSelect = (value: number) => {
    setRowsPerPage(value);
    setPage(1);
  };

  // Handle select change for date filter
  const handleSelectChange = useCallback(
    (keys: any) => {
      const selectedKey = Array.from(keys)[0] as DateFilterType;
      if (selectedKey) {
        handleFilterChange(selectedKey);
      }
    },
    [handleFilterChange]
  );

  // Filter Controls
  const filter = useMemo(
    () => (
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3 dark:border-gray-800">
        <h2 className="text-sm font-semibold text-gray-800 dark:text-gray-100">
          {dvsn_CD ? `${dvsn_CD} · ${t('sump.leave')}` : t('sump.leave')}
        </h2>
        <div className="flex items-center gap-3">
          <Select
            selectedKeys={dateFilter !== 'manual' ? [dateFilter] : []}
            onSelectionChange={handleSelectChange}
            placeholder="Select period"
            size="sm"
            className="w-[130px] min-w-0"
            classNames={{
              trigger:
                'h-8 rounded-lg border text-gray-700 shadow-sm dark:border dark:bg-gray-800/50 dark:text-gray-200',
              value: 'text-sm',
              selectorIcon: 'text-gray-500'
            }}
            variant="bordered"
          >
            <SelectItem key="today">{t('sump.today')}</SelectItem>
            <SelectItem key="thisWeek">{t('sump.thisWeek')}</SelectItem>
            <SelectItem key="lastWeek">{t('sump.lastWeek')}</SelectItem>
          </Select>
          <DateRangePicker
            className="relative w-[20px] bg-transparent text-center text-sm dark:text-white"
            fullWidth
            visibleMonths={2}
            granularity="day"
            variant="bordered"
            value={dateValue as any}
            onChange={handleDateRangeChange}
            classNames={{
              input: 'hidden',
              segment: 'hidden',
              separator: 'hidden',
              inputWrapper: 'w-0 border-none px-0'
            }}
          />
        </div>
      </div>
    ),
    [dateFilter, handleSelectChange, handleDateRangeChange, dvsn_CD, dateValue]
  );

  /* Min height for content area so card height is consistent with/without data */
  const contentMinHeight = 'min-h-[26rem]';

  if (isLoading) {
    return (
      <div className="flex h-full min-h-0 w-full flex-col rounded-2xl bg-white p-4 shadow-md dark:border dark:bg-transparent lg:p-5">
        {filter}
        {/* rows like the loaded list: name, then dates */}
        <Loading className={`mt-3 flex-1 space-y-1 ${contentMinHeight}`}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="space-y-2 border-l-4 border-gray-100 py-2.5 pl-3 dark:border-gray-800"
            >
              <Skeleton className={i % 2 ? 'h-4 w-1/2' : 'h-4 w-2/3'} />
              <Skeleton className="h-3 w-40" />
            </div>
          ))}
        </Loading>
      </div>
    );
  }

  if (leaveList.length === 0) {
    return (
      <div className="flex h-full min-h-0 w-full flex-col rounded-2xl bg-white p-4 shadow-md dark:border dark:bg-transparent lg:p-5">
        {filter}
        <div
          className={`flex flex-1 flex-col items-center justify-center py-12 ${contentMinHeight}`}
        >
          <Image
            width={120}
            height={120}
            alt="No Record"
            src={no_data}
            className="opacity-70"
          />
          <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
            {t('sump.noLeave')}
          </p>
        </div>
      </div>
    );
  }

  /** First line: "Name (Leave Type)" – bold/dark */
  const getLeaveTitle = (leave: LeaveItem) => {
    const name = leave.user?.fullName || '-';
    const type = leave.leaveTypeName;
    return type ? `${name} (${type})` : name;
  };

  /** Second line: date/time range – lighter, smaller */
  const getLeaveDateRange = (leave: LeaveItem) => {
    const startShiftStr = formatShift(leave.startShift);
    const endShiftStr = formatShift(leave.endShift);
    const startPart = `${formatDate(leave.startDate)}${
      startShiftStr ? `(${startShiftStr})` : ''
    }`;
    const endPart = `${formatDate(leave.endDate)}${
      endShiftStr ? `(${endShiftStr})` : ''
    }`;
    return leave.startDate === leave.endDate && !leave.endShift
      ? startPart
      : `${startPart} ~ ${endPart}`;
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-col rounded-2xl bg-white p-4 shadow-md dark:border dark:bg-transparent lg:p-5">
      {filter}

      <ul
        className="custom-scroll mt-3 max-h-[32rem] min-h-0 flex-1 space-y-1 overflow-y-auto pr-1 dark:divide-gray-800"
        style={{ minHeight: '14rem' }}
      >
        {paginatedLeaves.map((leave, index) => (
          <li
            key={`${leave.user?.fullName}-${leave.startDate}-${index}`}
            className="flex border-l-4 border-teal-400 py-2.5 pl-3 transition-colors hover:bg-gray-50/80 dark:border-teal-500 dark:hover:bg-gray-800/40"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 overflow-hidden">
              <span className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">
                {getLeaveTitle(leave)}
              </span>
              <div className="flex min-w-0 items-center justify-between gap-2 overflow-hidden">
                <span className="min-w-0 shrink-0 overflow-hidden text-ellipsis whitespace-nowrap text-xs text-teal-600 dark:text-teal-400">
                  {getLeaveDateRange(leave)}
                </span>
                {leave.reason && (
                  <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-right text-xs text-gray-500 dark:text-gray-400">
                    {leave.reason}
                  </span>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Pagination */}
      <div className="mt-3 flex shrink-0 justify-center border-t border-gray-100 pt-4 dark:border-gray-800">
        <Pagination
          page={currentPage}
          pages={totalPages}
          rowsPerPage={rowsPerPage}
          totalRecords={totalRecords}
          setPage={setPage}
          onRowsPerPageChange={(rows) => {
            setRowsPerPage(rows);
            setPage(1);
          }}
        />
      </div>
    </div>
  );
}
