'use client';

import { getNewAttendancesOrganization } from '@/backend/attendances';
import { showToast } from '@/backend/leaveManage';
import { UserClient } from '@/components/tables/user-tables/client';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Note } from 'iconsax-react';
import { useCallback, useEffect, useState } from 'react';
import { DateRange } from 'react-day-picker';
import {
  DateValue,
  parseAbsoluteToLocal,
  startOfWeek,
  startOfMonth,
  startOfYear,
  today
} from '@internationalized/date';
import { DateRangePicker } from '@nextui-org/react';
import { RangeValue } from '@react-types/shared';
import {
  isValidDateRange,
  formatDateValueToYYYYMMDD,
  getApiErrorMessage
} from '@/lib/dateRangeUtils';
import { useDebouncedDateRangeEffect } from '@/hooks/useDebouncedDateRangeEffect';

// Function to get the current date as DateValue
const getCurrentDateValue = (): DateValue => {
  const now = new Date();
  const isoString = now.toISOString().split('T')[0]; // Format as YYYY-MM-DD
  return parseAbsoluteToLocal(`${isoString}T00:00:00Z`);
};

// Function to format DateValue as YYYY-MM-DD
const formatDateValue = (dateValue: DateValue): string => {
  const year = dateValue.year;
  const month = String(dateValue.month).padStart(2, '0');
  const day = String(dateValue.day).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function Page() {
  const [isLoadingFetchData, setIsisLoadingFetchData] = useState<boolean>(true);

  // Date range state – allow undefined when cleared
  const currentDateValue = getCurrentDateValue();
  const defaultRange = { start: currentDateValue, end: currentDateValue };
  const [date, setDate] = useState<
    { start: DateValue; end: DateValue } | undefined
  >(defaultRange);

  const [dateList, setDateList] = useState<any>([]);
  const [inRank, setInRank] = useState(0);
  const [outRank, setOutRank] = useState(0);
  const [selectedDepartmentCode, setSelectedDepartmentCode] = useState('');
  const [isInitialStateRestored, setIsInitialStateRestored] = useState(false);

  // Debug log for selectedDepartmentCode changes
  useEffect(() => {}, [selectedDepartmentCode]);

  // Save date range to localStorage
  const saveDateRangeToStorage = (dateRange: {
    start: DateValue;
    end: DateValue;
  }) => {
    if (typeof window !== 'undefined') {
      const dateRangeToSave = {
        start: formatDateValue(dateRange.start),
        end: formatDateValue(dateRange.end)
      };
      localStorage.setItem('attms-date-range', JSON.stringify(dateRangeToSave));
    }
  };

  // Save quick select state to localStorage
  const saveQuickSelectToStorage = (quickSelectKey: string) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('attms-quick-select', quickSelectKey);
    }
  };

  // Save department filter to localStorage
  const saveDepartmentToStorage = (departmentCode: string) => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('attms-department', departmentCode);
    }
  };

  // Quick select handler - supports different time periods
  const handleQuickSelect = (period: string | number) => {
    const todayDate = today('UTC');
    let start: DateValue;
    let quickSelectKey: string;

    if (typeof period === 'string') {
      quickSelectKey = period;
      switch (period) {
        case 'this-week':
          // First day of this week (Monday) until current date
          start = startOfWeek(todayDate, 'en-US', 'mon');
          break;
        case 'this-month':
          // First day of this month until current date
          start = startOfMonth(todayDate);
          break;
        case 'this-year':
          // 01-01-thisYear until current date
          start = startOfYear(todayDate);
          break;
        default:
          start = todayDate;
      }
    } else {
      // Handle numeric months for "Last" periods
      quickSelectKey =
        period === 1 ? '1-month' : period === 3 ? '3-months' : '1-year';
      const todayDateObj = new Date();
      const startDate = new Date(todayDateObj);
      startDate.setMonth(startDate.getMonth() - period);
      start = parseAbsoluteToLocal(
        `${startDate.toISOString().split('T')[0]}T00:00:00Z`
      );
    }

    const newDateRange = { start, end: todayDate };
    setDate(newDateRange);
    saveDateRangeToStorage(newDateRange);
    saveQuickSelectToStorage(quickSelectKey);
  };

  // Handler for date range change – safe when clearing
  const handleDateChange = (newRange: any) => {
    if (newRange?.start && newRange?.end) {
      setDate(newRange);
      saveDateRangeToStorage(newRange);
      if (typeof window !== 'undefined') {
        localStorage.removeItem('attms-quick-select');
      }
    } else {
      setDate(undefined);
    }
  };

  // Handler for late range change from UserClient
  const handleRangeChange = (range: {
    label: string;
    inRank: number;
    outRank: number;
  }) => {
    setInRank(range.inRank);
    setOutRank(range.outRank);
  };

  // Handler for department change from UserClient
  const handleDepartmentChange = (departmentCode: string) => {
    setSelectedDepartmentCode(departmentCode);
    saveDepartmentToStorage(departmentCode);
  };
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const restoreState = () => {
      const urlParams = new URLSearchParams(window.location.search);
      const fromDate = urlParams.get('from');
      const toDate = urlParams.get('to');

      // 1. Coming back from detail → restore from localStorage
      if (fromDate && toDate) {
        // Restore date range from localStorage (not from URL)
        const savedDateRange = localStorage.getItem('attms-date-range');
        if (savedDateRange) {
          try {
            const parsedDateRange = JSON.parse(savedDateRange);
            const start = parseAbsoluteToLocal(
              `${parsedDateRange.start}T00:00:00Z`
            );
            const end = parseAbsoluteToLocal(
              `${parsedDateRange.end}T00:00:00Z`
            );
            const range = { start, end };
            setDate(range);
          } catch (error) {
            // Fallback to URL parameters if localStorage fails
            const start = parseAbsoluteToLocal(`${fromDate}T00:00:00Z`);
            const end = parseAbsoluteToLocal(`${toDate}T00:00:00Z`);
            const range = { start, end };
            setDate(range);
          }
        } else {
          // Fallback to URL parameters if no saved date range
          const start = parseAbsoluteToLocal(`${fromDate}T00:00:00Z`);
          const end = parseAbsoluteToLocal(`${toDate}T00:00:00Z`);
          const range = { start, end };
          setDate(range);
        }

        // Restore department filter from localStorage
        const savedDepartment = localStorage.getItem('attms-department');
        if (savedDepartment) {
          setSelectedDepartmentCode(savedDepartment);
        }

        // Restore quick select from localStorage
        const savedQuickSelect = localStorage.getItem('attms-quick-select');
        // Mark initial state restoration as complete
        setIsInitialStateRestored(true);
        // Clear URL parameters after a short delay to allow UserClient to read them first
        setTimeout(() => {
          window.history.replaceState({}, '', window.location.pathname);
        }, 200);
        return;
      }
      // Clear all saved states
      localStorage.removeItem('attms-date-range');
      localStorage.removeItem('attms-quick-select');
      localStorage.removeItem('attms-department');
      // Set default values
      setSelectedDepartmentCode('');
      const todayDate = getCurrentDateValue();
      setDate({ start: todayDate, end: todayDate });
      // Mark initial state restoration as complete
      setIsInitialStateRestored(true);
    };

    restoreState();
  }, []);

  const resetData = useCallback(() => {
    setDateList([]);
  }, []);

  const fetchData = useCallback(() => {
    if (!date?.start || !date?.end) return;
    setIsisLoadingFetchData(true);
    const request = {
      startDate: formatDateValueToYYYYMMDD(date.start),
      endDate: formatDateValueToYYYYMMDD(date.end),
      dvsn_CD: selectedDepartmentCode
    };
    getNewAttendancesOrganization(request)
      .then((response) => {
        const data = response?.data?.payload || [];
        setDateList(data.map(mapApiResponseToCustomFormat));
      })
      .catch((err: any) =>
        showToast(getApiErrorMessage(err, 'Error fetching attendance'))
      )
      .finally(() => setIsisLoadingFetchData(false));
  }, [date, selectedDepartmentCode]);

  useDebouncedDateRangeEffect(date, fetchData, resetData, {
    isReady: isInitialStateRestored,
    debounceMs: 400,
    deps: [inRank, outRank, selectedDepartmentCode]
  });

  // Function map api
  function mapApiResponseToCustomFormat(apiResponse: any) {
    const {
      loginId,
      fullName,
      internalId,
      departmentName,
      profilePhoto,
      // startTime,
      // endTime,
      totLateIn1_5,
      totLateTime1_5,
      totLateIn5_15,
      totLateTime5_15,
      totLateIn15_60,
      totLateTime15_60,
      totLateInOver_60,
      totLateTimeOver_60,
      totMissIn,
      totEarlyOut,
      totMissOut,
      totEarlyOutTime,
      totEarlyOut1_5,
      totEarlyOutTime1_5,
      totEarlyOut5_15,
      totEarlyOutTime5_15,
      totEarlyOut15_60,
      totEarlyOutTime15_60,
      totEarlyOutOver_60,
      totEarlyOutTimeOver_60,
      totPenalty
    } = apiResponse;
    return {
      id: {
        loginId,
        fullName,
        name: fullName,
        profilePhoto
      },
      internalId: internalId || '-',
      departmentName: departmentName || '-',
      // workTime: `${(startTime || '00:00').substring(0, 5).replace(/^0/, '')}~${(
      //   endTime || '00:00'
      // )
      //   .substring(0, 5)
      //   .replace(/^0/, '')}`,
      totLateIn1_5,
      totLateTime1_5,
      totLateIn5_15,
      totLateTime5_15,
      totLateIn15_60,
      totLateTime15_60,
      totLateInOver_60,
      totLateTimeOver_60,
      totMissIn,
      // totEarlyOut,
      // totEarlyOutTime,
      totEarlyOut1_5,
      totEarlyOutTime1_5,
      totEarlyOut5_15,
      totEarlyOutTime5_15,
      totEarlyOut15_60,
      totEarlyOutTime15_60,
      totEarlyOutOver_60,
      totEarlyOutTimeOver_60,
      totMissOut,
      totPenalty,
      // combined columns shown by default; the per-range columns stay available in "Columns"
      totLate: summarize(
        [totLateIn1_5, totLateIn5_15, totLateIn15_60, totLateInOver_60],
        [totLateTime1_5, totLateTime5_15, totLateTime15_60, totLateTimeOver_60]
      ),
      totEarly: summarize(
        [totEarlyOut1_5, totEarlyOut5_15, totEarlyOut15_60, totEarlyOutOver_60],
        [
          totEarlyOutTime1_5,
          totEarlyOutTime5_15,
          totEarlyOutTime15_60,
          totEarlyOutTimeOver_60
        ]
      )
    };
  }

  /** "3 · 1h 05m" from bucket counts and Postgres interval texts ("01:02:03", "1 day 02:00:00"). */
  function summarize(counts: any[], times: any[]) {
    const n = counts.reduce((a, c) => a + (Number(c) || 0), 0);
    if (!n) return '-';
    const seconds = times.reduce((a, t) => {
      const m = String(t || '').match(/(?:(\d+) days? )?(\d+):(\d+):(\d+)/);
      return m
        ? a +
            (Number(m[1] || 0) * 86400 +
              Number(m[2]) * 3600 +
              Number(m[3]) * 60 +
              Number(m[4]))
        : a;
    }, 0);
    const h = Math.floor(seconds / 3600);
    const min = Math.round((seconds % 3600) / 60);
    return `${n} · ${h ? `${h}h ` : ''}${String(min).padStart(
      h ? 2 : 1,
      '0'
    )}m`;
  }

  return (
    <div className="custom-scroll h-full overflow-y-auto">
      <div className="space-y-4 px-5 pt-5">
        <div className="z-1 sticky top-0 bg-white dark:bg-background">
          {/* <div className="flex items-center justify-between space-y-2">
            <h2 className="text-center text-2xl font-bold sm:text-3xl">
              <span className="gradient-text mr-2">
                <span className="flex items-center gap-2 text-[#596AF4] dark:text-white">
                  <Note variant="Bold" size="32" />
                  MY DEPARTMENT ATTENDANCH
                </span>
              </span>
            </h2>
          </div> */}
          <UserClient
            listType={{ uid: dateList, type: 'attms' }}
            isLoadingFetchData={isLoadingFetchData}
            setIsReload={() => {}}
            dateValue={date ?? defaultRange}
            onDateChange={handleDateChange}
            inRank={inRank}
            outRank={outRank}
            setInRank={setInRank}
            setOutRank={setOutRank}
            onRangeChange={handleRangeChange}
            onDepartmentChange={handleDepartmentChange}
            handleQuickSelect={handleQuickSelect}
            selectedDepartmentCodeProp={selectedDepartmentCode}
          />
        </div>
      </div>
    </div>
  );
}
