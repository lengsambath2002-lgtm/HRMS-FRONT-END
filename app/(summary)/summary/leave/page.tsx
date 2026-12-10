'use client';

import { myLeave } from '@/backend/leave';
import BreadCrumb from '@/components/breadcrumb';
import { UserClient } from '@/components/tables/user-tables/client';
import { DateValue, parseAbsoluteToLocal } from '@internationalized/date';
import React, { useCallback, useState } from 'react';
import { RangeValue } from '@react-types/shared';
import { DateRangePicker } from '@nextui-org/react';
import { DateRange } from 'react-day-picker';
import { DatePickerWithRange } from '@/components/datecustom/calendar';
import { showToast } from '@/backend/leaveManage';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  isValidDateRange,
  formatDateValueToYYYYMMDD,
  getApiErrorMessage
} from '@/lib/dateRangeUtils';
import { useDebouncedDateRangeEffect } from '@/hooks/useDebouncedDateRangeEffect';

interface MyLeaveResponse {
  data: {
    payload: any;
    pagination: any;
  };
}

const breadcrumbItems = [{ title: 'Leave', link: '/summary/leave' }];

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

// const formatDateValue = (date: Date) => {
//   return date.toISOString().split('T')[0]; // Extract only YYYY-MM-DD
// };

const formatDateValue = (date: DateValue): string => {
  const year = date.year;
  const month = String(date.month).padStart(2, '0');
  const day = String(date.day).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function Page() {
  const [isReload, setIsReload] = useState<boolean>(false);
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
  const [dateList, setDateList] = useState<any>([]);

  const resetData = useCallback(() => {
    setDateList([]);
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
    handleDataChange({
      startDate: formatDateValueToYYYYMMDD(date.start),
      endDate: formatDateValueToYYYYMMDD(date.end)
    });
  }, [date]);

  useDebouncedDateRangeEffect(date, fetchData, resetData, {
    debounceMs: 400,
    deps: [isReload]
  });

  const handleDateChange = (newRange: any) => {
    if (newRange?.start && newRange?.end) {
      setDate(newRange);
    } else {
      setDate(undefined);
    }
  };

  const handleDataChange = async ({ startDate, endDate }: any) => {
    setIsisLoadingFetchData(true);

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
      const response = (await myLeave(request)) as MyLeaveResponse;
      const mappedData = response?.data?.payload?.data || [];
      // Update response value
      const updateData = mappedData.map((itemleaveTypeId: any) => {
        // Extract manager information from approver array
        const manager1 =
          itemleaveTypeId.approver && itemleaveTypeId.approver.length > 0
            ? itemleaveTypeId.approver[0].name ||
              itemleaveTypeId.approver[0].fullName ||
              ''
            : '';

        const manager2 =
          itemleaveTypeId.approver && itemleaveTypeId.approver.length > 1
            ? itemleaveTypeId.approver[1].name ||
              itemleaveTypeId.approver[1].fullName ||
              ''
            : '';

        // Get manager approval/rejection status
        const managerApproved = itemleaveTypeId.managerApproved || [];
        const managerRejected = itemleaveTypeId.managerRejected || [];

        // Determine status for manager1
        let manager1Status = null;
        if (itemleaveTypeId.approver && itemleaveTypeId.approver.length > 0) {
          const manager1BizplayId = itemleaveTypeId.approver[0].bizplayId;
          if (managerApproved.includes(manager1BizplayId)) {
            manager1Status = 'ACCEPTED';
          } else if (managerRejected.includes(manager1BizplayId)) {
            manager1Status = 'REJECTED';
          }
        }

        // Determine status for manager2
        let manager2Status = null;
        if (itemleaveTypeId.approver && itemleaveTypeId.approver.length > 1) {
          const manager2BizplayId = itemleaveTypeId.approver[1].bizplayId;
          if (managerApproved.includes(manager2BizplayId)) {
            manager2Status = 'ACCEPTED';
          } else if (managerRejected.includes(manager2BizplayId)) {
            manager2Status = 'REJECTED';
          }
        }
        // Use status directly from API (backend handles status calculation)
        const overallStatus = itemleaveTypeId.status;

        // Map leave type
        let leaveTypeDisplay = itemleaveTypeId.leaveTypeId;
        switch (itemleaveTypeId.leaveTypeId) {
          case 'SICK_LEAVE':
            leaveTypeDisplay = 'Sick Leave';
            break;
          case 'SPECIAL_LEAVE':
            leaveTypeDisplay = 'Special leave';
            break;
          case 'ANNUAL_LEAVE':
            leaveTypeDisplay = 'Annual leave';
            break;
          case 'MATERNITY_LEAVE':
            leaveTypeDisplay = 'Maternity leave';
            break;
          case 'WORK_RELATED_LEAVE':
            leaveTypeDisplay = 'Work related leave';
            break;
          default:
            leaveTypeDisplay = itemleaveTypeId.leaveTypeId;
        }

        return {
          ...itemleaveTypeId,
          status: overallStatus, // Use calculated status
          leaveTypeId: leaveTypeDisplay,
          manager1: manager1,
          manager2: manager2,
          manager1Status: manager1Status,
          manager2Status: manager2Status
        };
      });
      setDateList(updateData);
      setStatusCounts({
        All: response?.data?.pagination?.total_elements || 0,
        Request: response?.data?.payload?.request_count || 0,
        Pending: response?.data?.payload?.pending_count || 0,
        Accepted: response?.data?.payload?.accepted_count || 0,
        Rejected: response?.data?.payload?.rejected_count || 0
      });
    } catch (error: any) {
      showToast(getApiErrorMessage(error, 'Error fetching leave'));
    } finally {
      setIsisLoadingFetchData(false);
    }
  };

  return (
    <div className="dz-1 dark:bg-backgroundark:bg-transparent sticky top-0 h-full bg-white dark:bg-background">
      {/* <div className="h-full flex-1 px-9"> */}
      <div className="space-y-4 px-5 pt-5">
        {/* <BreadCrumb items={breadcrumbItems} /> */}
        <div className="z-1 sticky top-0 bg-white dark:bg-background">
          <div className="relative">
            {/* Table component to display leave data */}
            <UserClient
              listType={{ uid: dateList, type: 'leave' }}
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
