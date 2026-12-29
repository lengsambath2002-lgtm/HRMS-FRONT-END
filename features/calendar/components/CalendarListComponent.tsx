'use client';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { fmtDay } from '@/lib/listFormat';
import { getLeaveCalendar } from '@/features/requests/api/requests';

/** WorkShift 0 / 1 of GET /v1/requests/calendar as the list's MORNING / EVENING. */
const shiftName = (s: number | null | undefined) =>
  s === 0 ? 'MORNING' : s === 1 ? 'EVENING' : undefined;
import { useEffect, useState, useCallback, useRef } from 'react';
import type { Preload } from '@/lib/preload';
import { RangeCalendar } from '@nextui-org/react';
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
import { Calendar as CalendarIcon, CalendarRemove } from 'iconsax-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover';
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

type DateFilterType = 'today' | 'thisWeek' | 'lastWeek' | 'manual';
export default function CalendarListComponent({
  preload
}: {
  /** today's team leave from the dashboard's GET /v1/me/home (first load only) */
  preload?: Preload<LeaveItem[]>;
} = {}) {
  const { t, lang } = useI18n();
  const [leaveList, setLeaveList] = useState<LeaveItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  /** bumped by Retry to load the same period again */
  const [retry, setRetry] = useState(0);
  const [rangeOpen, setRangeOpen] = useState(false);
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
        setRangeOpen(false);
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

        // my team's approved and open leave (my department and my part of the organization)
        const response = await getLeaveCalendar({
          from: format(dateRange.startDate, 'yyyy-MM-dd'),
          to: format(dateRange.endDate, 'yyyy-MM-dd'),
          scope: 'team'
        });
        const leaveData: LeaveItem[] = (response?.data?.payload || []).map(
          (r) => ({
            user: {
              fullName: r.employee?.fullName || r.employee?.loginId || '',
              department: { name: r.employee?.department || '' }
            },
            startDate: r.startDate,
            endDate: r.endDate,
            status: r.status,
            leaveTypeId: r.leaveTypeId ?? undefined,
            leaveTypeName: r.leaveTypeName ?? undefined,
            startShift: shiftName(r.startShift),
            endShift: shiftName(r.endShift),
            workDayFraction: r.days ?? undefined
          })
        );
        setLeaveList(leaveData);

        // Update ref with current params after successful fetch
        previousParamsRef.current = {
          dateFilter,
          manualDateRange,
          dvsn_CD
        };
      } catch (err: any) {
        setError(err?.message || t('cal.teamLeaveFailed'));
        console.error('Error fetching calendar:', err);
      } finally {
        setIsLoading(false);
      }
    };

    fetchTeamCalendar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateFilter, manualDateRange, dvsn_CD, preload?.ready, retry]);

  const reload = () => {
    previousParamsRef.current = null;
    setRetry((n) => n + 1);
  };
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

  const rangeText =
    dateFilter === 'manual' && manualDateRange
      ? `${fmtDay(format(manualDateRange.from, 'yyyy-MM-dd'), lang)} – ${fmtDay(
          format(manualDateRange.to, 'yyyy-MM-dd'),
          lang
        )}`
      : null;

  // Filter Controls
  const filter = (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
      <h2 className="text-lg font-semibold text-foreground">
        {dvsn_CD ? `${dvsn_CD} · ${t('sump.leave')}` : t('sump.leave')}
      </h2>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="team-leave-period" className="sr-only">
          {t('cal.periodLabel')}
        </label>
        <NativeSelect
          id="team-leave-period"
          value={dateFilter !== 'manual' ? dateFilter : ''}
          onChange={(e) => {
            const v = e.target.value as DateFilterType;
            if (v) handleFilterChange(v);
          }}
          wrapperClassName="w-auto min-w-[8.5rem]"
          className="h-10 text-sm"
        >
          {dateFilter === 'manual' && (
            <option value="" disabled>
              {t('cal.selectPeriod')}
            </option>
          )}
          <option value="today">{t('sump.today')}</option>
          <option value="thisWeek">{t('sump.thisWeek')}</option>
          <option value="lastWeek">{t('sump.lastWeek')}</option>
        </NativeSelect>
        <Popover open={rangeOpen} onOpenChange={setRangeOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="secondary"
              size="sm"
              className="h-10"
              aria-pressed={dateFilter === 'manual'}
            >
              <CalendarIcon size={16} color="currentColor" />
              <span className="tabular-nums">
                {rangeText || t('cal.customRange')}
              </span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-auto p-2">
            <RangeCalendar
              aria-label={t('cal.customRange')}
              visibleMonths={1}
              value={dateValue as any}
              onChange={handleDateRangeChange as any}
            />
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );

  /* Min height for content area so card height is consistent with/without data */
  const contentMinHeight = 'min-h-[26rem]';
  const shell = 'flex h-full min-h-0 w-full flex-col p-4 sm:p-5';

  if (isLoading) {
    return (
      <Card className={shell}>
        {filter}
        {/* rows like the loaded list: name, then dates */}
        <Loading className={`mt-3 flex-1 space-y-1 ${contentMinHeight}`}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="space-y-2 border-l-4 border-border py-2.5 pl-3"
            >
              <Skeleton className={i % 2 ? 'h-4 w-1/2' : 'h-4 w-2/3'} />
              <Skeleton className="h-3 w-40" />
            </div>
          ))}
        </Loading>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className={shell}>
        {filter}
        <div
          className={`mt-3 flex flex-1 flex-col justify-center ${contentMinHeight}`}
        >
          <ErrorState message={error} onRetry={reload} />
        </div>
      </Card>
    );
  }

  if (leaveList.length === 0) {
    return (
      <Card className={shell}>
        {filter}
        <div
          className={`mt-3 flex flex-1 flex-col justify-center ${contentMinHeight}`}
        >
          <EmptyState
            icon={<CalendarRemove size={40} color="currentColor" />}
            title={t('sump.noLeave')}
          />
        </div>
      </Card>
    );
  }

  /** First line: "Name (Leave Type)" – bold/dark */
  const getLeaveTitle = (leave: LeaveItem) => {
    const name = leave.user?.fullName || '-';
    const type = leave.leaveTypeName;
    return type ? `${name} (${type})` : name;
  };

  /** Second line: the dates in the app's usual style; a half day says morning or afternoon */
  const getLeaveDateRange = (leave: LeaveItem) => {
    const half = (shift?: string) => {
      const s = (shift || '').toUpperCase();
      return s === 'MORNING'
        ? ` (${t('rf.morning').toLowerCase()})`
        : s === 'EVENING' || s === 'AFTERNOON'
        ? ` (${t('rf.afternoon').toLowerCase()})`
        : '';
    };
    const oneDay = !leave.endDate || leave.endDate === leave.startDate;
    if (oneDay) {
      // the same half on both ends is a half day; morning to afternoon is the whole day
      const same =
        (leave.startShift || '').toUpperCase() ===
        (leave.endShift || '').toUpperCase();
      return (
        fmtDay(leave.startDate, lang) + (same ? half(leave.startShift) : '')
      );
    }
    return `${fmtDay(leave.startDate, lang)}${half(
      leave.startShift
    )} – ${fmtDay(leave.endDate, lang)}${half(leave.endShift)}`;
  };

  return (
    <Card className={shell}>
      {filter}

      <ul
        className="custom-scroll mt-3 max-h-[32rem] min-h-0 flex-1 space-y-1 overflow-y-auto pr-1"
        style={{ minHeight: '14rem' }}
      >
        {paginatedLeaves.map((leave, index) => (
          <li
            key={`${leave.user?.fullName}-${leave.startDate}-${index}`}
            className="flex border-l-4 border-teal-500 py-2.5 pl-3"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 overflow-hidden">
              <span className="line-clamp-2 text-sm font-semibold text-foreground">
                {getLeaveTitle(leave)}
              </span>
              <div className="flex min-w-0 items-center justify-between gap-2 overflow-hidden">
                <span className="min-w-0 shrink-0 text-xs tabular-nums text-teal-700 dark:text-teal-300">
                  {getLeaveDateRange(leave)}
                </span>
                {leave.reason && (
                  <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-right text-xs text-muted-foreground">
                    {leave.reason}
                  </span>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* Pagination */}
      <div className="mt-3 flex shrink-0 justify-center border-t border-border pt-4">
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
    </Card>
  );
}
