'use client';
import { attendancesByUser } from '@/backend/attendances';
import BreadCrumb from '@/components/breadcrumb';
import { UserClient } from '@/components/tables/user-tables/client';
import { DateValue, parseAbsoluteToLocal } from '@internationalized/date';
import { DateRangePicker } from '@nextui-org/react';
import React, { useCallback, useState } from 'react';
import { RangeValue } from '@react-types/shared';
import toast from 'react-hot-toast';
import debounce from 'lodash.debounce';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  isValidDateRange,
  formatDateValueToYYYYMMDD,
  getApiErrorMessage
} from '@/lib/dateRangeUtils';
import { useDebouncedDateRangeEffect } from '@/hooks/useDebouncedDateRangeEffect';
const breadcrumbItems = [{ title: 'Attendance', link: '/summary/attendance' }];

// Function to get the current date as DateValue
const getCurrentDateValue = (): DateValue => {
  const now = new Date();
  const isoString = now.toISOString().split('T')[0]; // Format as YYYY-MM-DD
  return parseAbsoluteToLocal(`${isoString}T00:00:00Z`);
};

// Function to get the date one month before the current date as DateValue
const getPreviousMonthDateValue = (): DateValue => {
  const now = new Date();
  now.setMonth(now.getMonth() - 1);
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
const showToast = debounce((message) => {
  toast.error(message);
}, 100);
export default function Page() {
  const [isLoadingFetchData, setIsisLoadingFetchData] = useState<boolean>(true);
  const [isReload, setIsReload] = useState<boolean>(false);

  // Date range picker – allow undefined when cleared
  const currentDateValue = getCurrentDateValue();
  const previousMonthDateValue = getPreviousMonthDateValue();
  const defaultRange: RangeValue<DateValue> = {
    start: previousMonthDateValue,
    end: currentDateValue
  };
  const [date, setDate] = useState<RangeValue<DateValue> | undefined>(
    defaultRange
  );

  const [dateList, setDateList] = useState<any>([]);
  const [lateCount, setLateCount] = useState<number>(0);
  const [missedCount, setMissedCount] = useState<number>(0);
  const [attendanceFilter, setAttendanceFilter] = useState<string>('ALL');

  const resetData = useCallback(() => {
    setDateList([]);
    setLateCount(0);
    setMissedCount(0);
  }, []);

  const mapAttendanceFilterToApi = (filterLabel: string) => {
    switch (filterLabel) {
      case '5min-15min':
        return 'LT15';
      case '15min-1h':
        return '15TO60';
      case '>1h':
        return 'GT60';
      case 'Missed in / out':
        return ' MISS_BOTH';
      default:
        return undefined;
    }
  };

  const fetchData = useCallback(() => {
    if (!date?.start || !date?.end) return;
    handleDataChange({
      startDate: formatDateValueToYYYYMMDD(date.start),
      endDate: formatDateValueToYYYYMMDD(date.end),
      filter: mapAttendanceFilterToApi(attendanceFilter)
    });
  }, [date, attendanceFilter]);

  useDebouncedDateRangeEffect(date, fetchData, resetData, {
    debounceMs: 400,
    deps: [attendanceFilter]
  });

  const handleDateChange = (newRange: any) => {
    if (newRange?.start && newRange?.end) {
      setDate(newRange);
    } else {
      setDate(undefined);
    }
  };

  const handleDataChange = async ({ startDate, endDate, filter }: any) => {
    setIsisLoadingFetchData(true);
    const request: any = {
      startDate,
      endDate
    };
    if (filter) {
      request.filter = filter;
    }

    try {
      const response = await attendancesByUser(request);
      const payload = response?.data?.payload;

      // Support both shapes: payload as array (legacy) or payload.attendance + lateCount + missedCount
      const attendanceArray = Array.isArray(payload)
        ? payload
        : payload?.attendance ?? [];
      const late =
        payload && !Array.isArray(payload) ? payload.lateCount ?? 0 : 0;
      const missed =
        payload && !Array.isArray(payload) ? payload.missedCount ?? 0 : 0;

      setLateCount(typeof late === 'number' ? late : Number(late) || 0);
      setMissedCount(typeof missed === 'number' ? missed : Number(missed) || 0);

      if (attendanceArray.length >= 0) {
        const mappedData = attendanceArray
          .map(mapApiResponseToCustomFormat)
          .filter((item: any) => item !== null) // Filter out null values
          .sort((a: any, b: any) => {
            // Sort by date in descending order (newest first)
            const dateA = new Date(a.date.split('-').reverse().join('-'));
            const dateB = new Date(b.date.split('-').reverse().join('-'));
            return dateB.getTime() - dateA.getTime();
          });
        setDateList(mappedData);
      } else {
        setDateList([]);
      }
    } catch (error: any) {
      showToast('Error fetching attendance: ');
      setDateList([]);
    } finally {
      setIsisLoadingFetchData(false);
    }
  };

  // Create refresh function that refetches data with current date range (only when valid)
  const refreshData = () => {
    if (date?.start && date?.end && isValidDateRange(date)) {
      handleDataChange({
        startDate: formatDateValueToYYYYMMDD(date.start),
        endDate: formatDateValueToYYYYMMDD(date.end),
        filter: mapAttendanceFilterToApi(attendanceFilter)
      });
    }
  };
  const formatNumericValue = (value: any, type: string) => {
    if (value === 0 || value === '0') return '-';
    if (value === '00:00:00') return '-'; // Handle time values that are 00:00:00
    if (value === 1 || value === '1') {
      if (type === 'miss') return 'Missed';
      if (type === 'early') return 'Early';
      if (type === 'late') return 'Late';
      return 'Yes';
    }
    return value || 'Normal';
  };
  const formatCheckInStatus = (lateIn: any, missIn: any) => {
    if (missIn === 1 || missIn === '1') return 'Missed';
    if (lateIn === 1 || lateIn === '1') return 'Late';
    return 'Normal';
  };

  const formatCheckOutStatus = (earlyOut: any, missOut: any) => {
    if (missOut === 1 || missOut === '1') return 'Missed';
    if (earlyOut === 1 || earlyOut === '1') return 'Early';
    return 'Normal';
  };
  const mapApiResponseToCustomFormat = (apiResponse: any) => {
    // Add safety check for apiResponse
    if (!apiResponse || typeof apiResponse !== 'object') {
      return null;
    }
    const {
      date,
      dayOfWeek,
      dayName,
      startTime,
      endTime,
      checkIn,
      checkOut,
      lateIn,
      missIn,
      earlyOut,
      missOut,
      lateTime,
      earlyOutTime,
      dayIs,
      expDay,
      holiday,
      reason
    } = apiResponse;

    // On weekends, hide only when both check-in and check-out are missing
    const isWeekend =
      (typeof dayIs === 'string' && dayIs.toUpperCase() === 'WEEKEND') ||
      (typeof dayOfWeek === 'string' &&
        ['SATURDAY', 'SUNDAY'].includes(dayOfWeek.toUpperCase())) ||
      (typeof dayName === 'string' && dayName.toUpperCase() === 'WEEKEND');

    // On holidays, hide only when both check-in and check-out are missing
    const isHoliday = holiday !== '';

    const noCheckIn =
      checkIn === null || checkIn === undefined || checkIn === '';
    const noCheckOut =
      checkOut === null || checkOut === undefined || checkOut === '';
    if ((isWeekend || isHoliday) && noCheckIn && noCheckOut) {
      return null;
    }

    // Format work time from startTime and endTime
    const workTime = `${formatTime(startTime)} - ${formatTime(endTime)}`;

    // Handle check-in and check-out times
    let formattedCheckIn = '-';
    let formattedCheckOut = '-';

    if (checkIn) {
      formattedCheckIn = formatTime(checkIn);
    } else if (missIn === 1) {
      formattedCheckIn = '-';
    }

    if (checkOut) {
      formattedCheckOut = formatTime(checkOut);
    } else if (missOut === 1) {
      formattedCheckOut = '-';
    }
    const remark1 = holiday !== '' ? `Holiday(${holiday})` : '';
    const remark2 = expDay !== '' ? `${expDay}` : '';
    const remarkAll =
      remark1 != '' && remark2 != ''
        ? remark1 + ', ' + remark2
        : remark1 + remark2;
    const result = {
      date: formatDate1(date),
      dayOfWeek: dayOfWeek,
      workTime,
      checkIn: formattedCheckIn,
      lateTime: formatNumericValue(lateTime, 'late'),
      checkInStatus: formatCheckInStatus(lateIn, missIn),
      checkOut: formattedCheckOut,
      earlyOutTime: formatNumericValue(earlyOutTime, 'early'),
      checkOutStatus: formatCheckOutStatus(earlyOut, missOut),
      dayIs: remarkAll,
      reason: reason || '-'
    };
    // If weekend or holiday, show '-' for exception-related fields
    if (
      isWeekend ||
      isHoliday ||
      (result.dayIs && result.dayIs !== 'WEEKDAY')
    ) {
      result.lateTime = '-';
      result.earlyOutTime = '-';
      result.checkInStatus = '-';
      result.checkOutStatus = '-';
      result.reason = '-';
    }
    return result;
  };

  const formatDate1 = (dateString: any) => {
    if (!dateString || typeof dateString !== 'string') {
      return 'N/A';
    }

    const parts = dateString.split('-');
    if (parts.length !== 3) {
      return 'N/A';
    }

    const [year, month, day] = parts;
    return `${day.padStart(2, '0')}-${month.padStart(2, '0')}-${year}`;
  };

  const formatTime = (timeString: any) => {
    if (!timeString || typeof timeString !== 'string') {
      return 'N/A';
    }

    const parts = timeString.split(':');
    if (parts.length < 2) {
      return 'N/A';
    }

    const [hour, minute] = parts;
    let hours = parseInt(hour);

    if (isNaN(hours)) {
      return 'N/A';
    }

    const isPM = hours >= 12;
    hours = hours % 12 || 12;
    return `${hours.toString().padStart(2, '0')}:${minute} ${
      isPM ? 'PM' : 'AM'
    }`;
  };

  return (
    <div className="h-full">
      <div className="space-y-4 px-5 pt-5">
        {/* <BreadCrumb items={breadcrumbItems} /> */}

        <div className="z-1 sticky top-0 bg-white dark:bg-background">
          {/* ----- Old calendar ----- */}
          {/* <CalendarDateRangePicker
          className="absolute end-0 z-10 mr-[293.5px] mt-[57px]"
          onDateChange={handleDateChange}
        /> */}
          {/* ----- New calendar ----- */}
          {/* <DateRangePicker
            className="w-50 absolute end-0 z-10 mr-[230px] text-sm"
            fullWidth
            visibleMonths={2}
            granularity="day"
            variant="bordered"
            value={date as any}
            onChange={handleDateChange as any}
          /> */}
          <UserClient
            listType={{
              uid: dateList,
              type: 'attendance',
              lateCount,
              missedCount
            }}
            isLoadingFetchData={isLoadingFetchData}
            setIsReload={setIsReload}
            refreshData={refreshData}
            onDateChange={handleDateChange}
            dateValue={date ?? defaultRange}
            onAttendanceFilterChange={setAttendanceFilter}
          />
        </div>
      </div>
    </div>
  );
}
