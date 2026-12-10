'use client';
import { myOverTime } from '@/backend/overTime';
import BreadCrumb from '@/components/breadcrumb';
import { DateValue, parseAbsoluteToLocal } from '@internationalized/date';
import { UserClient } from '@/components/tables/user-tables/client';
import { DateRangePicker } from '@nextui-org/react';
import { DateRange } from 'react-day-picker';
import { useCallback, useState } from 'react';
import { RangeValue } from '@react-types/shared';
import { ScrollArea } from '@/components/ui/scroll-area';
import toast from 'react-hot-toast';
import {
  isValidDateRange,
  formatDateValueToYYYYMMDD,
  getApiErrorMessage
} from '@/lib/dateRangeUtils';
import { useDebouncedDateRangeEffect } from '@/hooks/useDebouncedDateRangeEffect';

const breadcrumbItems = [{ title: 'Overtime', link: '/summary/overtime' }];

type paramsProps = {
  searchParams: {
    [key: string]: string | string[] | undefined;
  };
};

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

const formatDateValue = (date: DateValue): string => {
  const year = date.year;
  const month = String(date.month).padStart(2, '0'); // Month is 0-indexed
  const day = String(date.day).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function Page({ searchParams }: paramsProps) {
  const [isReload, setIsReload] = useState<boolean>(false);
  const [myLeaveList, setDataMyleave] = useState<any>([]);
  const [isLoadingFetchData, setIsisLoadingFetchData] = useState<boolean>(true);

  const oneMonthPreviousDate = getOneMonthBeforeCurrentDate();
  const currentDayOfMonth = getCurrentDateValue();
  const defaultRange: RangeValue<DateValue> = {
    start: oneMonthPreviousDate,
    end: currentDayOfMonth
  };

  const [date, setDate] = useState<RangeValue<DateValue> | undefined>(
    defaultRange
  );
  const [statusCounts, setStatusCounts] = useState({
    All: 0,
    Request: 0,
    Pending: 0,
    Accepted: 0,
    Rejected: 0
  });

  const resetData = useCallback(() => {
    setDataMyleave([]);
    setStatusCounts((c) => ({
      ...c,
      All: 0,
      Request: 0,
      Pending: 0,
      Accepted: 0,
      Rejected: 0
    }));
  }, []);

  const fetchData = useCallback(() => {
    if (!date?.start || !date?.end) return;
    handleMyOvertime({
      startDate: formatDateValueToYYYYMMDD(date.start),
      endDate: formatDateValueToYYYYMMDD(date.end)
    });
  }, [date]);

  useDebouncedDateRangeEffect(date, fetchData, resetData, {
    debounceMs: 400,
    deps: [isReload]
  });

  const handleMyOvertime = async ({ startDate, endDate }: any) => {
    const request = {
      startDate,
      endDate,
      pageable: {
        page: 0,
        size: 30,
        sort: ['']
      }
    };
    try {
      setIsisLoadingFetchData(true);
      const response = await myOverTime(request);
      const transformedData = response?.data?.payload?.data?.map(
        (item: any) => {
          const manager1 =
            item.approver &&
            Array.isArray(item.approver) &&
            item.approver.length > 0
              ? item.approver[0].fullName
              : '';
          const manager2 =
            item.approver &&
            Array.isArray(item.approver) &&
            item.approver.length > 1
              ? item.approver[1].fullName
              : '';
          const managerApproved = item.managerApproved || [];
          const managerRejected = item.managerRejected || [];
          let manager1Status = null;
          let manager2Status = null;
          if (item.approver && item.approver.length > 0) {
            const manager1BizplayId = item.approver[0].bizplayId;
            if (managerApproved.includes(manager1BizplayId)) {
              manager1Status = 'ACCEPTED';
            } else if (managerRejected.includes(manager1BizplayId)) {
              manager1Status = 'REJECTED';
            }
          }
          if (item.approver && item.approver.length > 1) {
            const manager2BizplayId = item.approver[1].bizplayId;
            if (managerApproved.includes(manager2BizplayId)) {
              manager2Status = 'ACCEPTED';
            } else if (managerRejected.includes(manager2BizplayId)) {
              manager2Status = 'REJECTED';
            }
          }
          return {
            ...item,
            leaveType: item.leaveType?.name,
            manager1: manager1,
            manager2: manager2,
            manager1Status: manager1Status,
            manager2Status: manager2Status
          };
        }
      );
      const updateData = transformedData.map((itemoverTimeTypeId: any) => {
        switch (itemoverTimeTypeId.overTimeType) {
          case 'WEEK_DAY':
            return { ...itemoverTimeTypeId, overTimeType: 'Weekday ' };
          case 'WEEKEND':
            return { ...itemoverTimeTypeId, overTimeType: 'Weekend' };
          case 'HOLIDAY':
            return { ...itemoverTimeTypeId, overTimeType: 'Holiday' };
          default:
            return itemoverTimeTypeId;
        }
      });
      setDataMyleave(updateData);
      setStatusCounts({
        All: response?.data?.pagination?.total_elements || 0,
        Request: response?.data?.payload?.request_count || 0,
        Pending: response?.data?.payload?.pending_count || 0,
        Accepted: response?.data?.payload?.accepted_count || 0,
        Rejected: response?.data?.payload?.rejected_count || 0
      });
      return response;
    } catch (error: any) {
      toast.error(getApiErrorMessage(error, 'Error fetching overtime'));
    } finally {
      setIsisLoadingFetchData(false);
    }
  };

  const handleDateChange = (newDateRange: any) => {
    if (newDateRange?.start && newDateRange?.end) {
      setDate(newDateRange);
    } else {
      setDate(undefined);
    }
  };

  return (
    <div className="h-full bg-white dark:bg-transparent">
      {/* <div className="h-full flex-1 px-9"> */}
      <div className="space-y-4 px-5 pt-5">
        {/* <BreadCrumb items={breadcrumbItems} /> */}
        <div className="z-1 sticky top-0 bg-white dark:bg-background">
          <div className="relative">
            <UserClient
              listType={{ uid: myLeaveList, type: 'overtime' }}
              isLoadingFetchData={isLoadingFetchData}
              setIsReload={setIsReload}
              dateValue={date ?? defaultRange}
              onDateChange={handleDateChange}
              statusCounts={statusCounts}
            />
          </div>
        </div>
      </div>
      {/* </div> */}
    </div>
  );
}
