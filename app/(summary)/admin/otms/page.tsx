'use client';
import { allOverTimeRuquest } from '@/backend/overTime';
import { UserClient } from '@/components/tables/user-tables/client';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Clock } from 'iconsax-react';
import { useCallback, useState } from 'react';
import { DateRange } from 'react-day-picker';
import { DatePickerWithRange } from '@/components/datecustom/calendar';
import { showToast } from '@/backend/leaveManage';
import { DateValue, parseAbsoluteToLocal } from '@internationalized/date';
import { RangeValue } from '@nextui-org/react';
import { refreshOvertimePendingCount } from '@/lib/deviceRefresh';
import {
  isValidDateRange,
  formatDateValueToYYYYMMDD,
  getApiErrorMessage
} from '@/lib/dateRangeUtils';
import { useDebouncedDateRangeEffect } from '@/hooks/useDebouncedDateRangeEffect';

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

// const formatDate = (date: Date) => {
//   return date.toISOString().split('T')[0]; // Extract only YYYY-MM-DD
// };

const formatDate = (date: DateValue): string => {
  const year = date.year;
  const month = String(date.month).padStart(2, '0'); // Month is 0-indexed
  const day = String(date.day).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function Page() {
  const [overtimeData, setOvertimeData] = useState<any>([]);
  const [isLoadingFetchData, setIsisLoadingFetchData] = useState<boolean>(true);

  const [totalElements, setTotalElement] = useState<any>();
  // Status counts from API (payload + pagination.total_elements for All)
  const [statusCounts, setStatusCounts] = useState({
    All: 0,
    Request: 0,
    Pending: 0,
    Accepted: 0,
    Rejected: 0
  });

  const oneMonthPreviousDate = getOneMonthBeforeCurrentDate();
  const currentDayOfMonth = getCurrentDateValue();
  const defaultRange: RangeValue<DateValue> = {
    start: oneMonthPreviousDate,
    end: currentDayOfMonth
  };

  const [date, setDate] = useState<RangeValue<DateValue> | undefined>(
    defaultRange
  );
  const [selectedDepartmentCode, setSelectedDepartmentCode] = useState('');
  const [activeTab, setActiveTab] = useState<string>('overtime'); // otms sub-tabs: overtime / workingdays / overtimebalances

  const handleTabChange = (tabName: string) => {
    setActiveTab(tabName);
  };

  const handleDepartmentChange = (departmentCode: string) => {
    setSelectedDepartmentCode(departmentCode);
  };

  const resetData = useCallback(() => {
    setOvertimeData([]);
    setStatusCounts({
      All: 0,
      Request: 0,
      Pending: 0,
      Accepted: 0,
      Rejected: 0
    });
  }, []);

  const fetchData = useCallback(() => {
    if (activeTab !== 'overtime') return;
    if (!date?.start || !date?.end) return;
    handleDataChange({
      startDate: formatDateValueToYYYYMMDD(date.start),
      endDate: formatDateValueToYYYYMMDD(date.end),
      dvsn_CD: selectedDepartmentCode
    });
  }, [date, selectedDepartmentCode, activeTab]);

  useDebouncedDateRangeEffect(date, fetchData, resetData, {
    isReady: activeTab === 'overtime',
    debounceMs: 400,
    deps: [selectedDepartmentCode]
  });

  const handleDateChange = (newRange: any) => {
    if (activeTab !== 'overtime') return;
    if (newRange?.start && newRange?.end) {
      setDate(newRange);
      refreshOvertimePendingCount({ start: newRange.start, end: newRange.end });
    } else {
      setDate(undefined);
      refreshOvertimePendingCount();
    }
  };

  // Function to handle data fetching based on a date range
  const handleDataChange = async ({ startDate, endDate, dvsn_CD }: any) => {
    setIsisLoadingFetchData(true);
    const request = {
      startDate,
      endDate,
      pageable: {
        page: 0,
        size: totalElements || 200,
        sort: 'DESC'
      },
      dvsn_CD: dvsn_CD
    };

    try {
      const response: any = await allOverTimeRuquest(request);
      const transformedData = response?.data?.payload?.data?.map(
        (item: any, index: any) => {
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
            internalId: item.user.internal_id || '-',
            id: { ...item.user, staticId: index + 1 },
            overtimeId: item.id,
            staticId: index + 1,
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

      setOvertimeData(updateData);

      setTotalElement(response?.data?.totalElements || 200);

      setStatusCounts({
        All: response?.data?.pagination?.total_elements || 0,
        Request: response?.data?.payload?.request_count || 0,
        Pending: response?.data?.payload?.pending_count || 0,
        Accepted: response?.data?.payload?.accepted_count || 0,
        Rejected: response?.data?.payload?.rejected_count || 0
      });
      return response;
    } catch (error: any) {
      showToast(getApiErrorMessage(error, 'Error fetching overtime requests'));
    } finally {
      setIsisLoadingFetchData(false);
    }
  };

  return (
    <div className="custom-scroll h-full overflow-y-auto">
      <div className="space-y-4 px-5 pt-5">
        {/* <div className="w-[53%] items-center justify-between rounded-[10px] bg-white p-10 px-10 dark:bg-[#222222] dark:text-white">
          <div className="flex items-center justify-between space-y-2">
            <h2 className="mb-3 text-center text-2xl font-bold sm:text-3xl">
              <span className="gradient-text mr-2">
                <span className="flex items-center space-x-3 text-[#596AF4] dark:text-[#596AF4]">
                  <Clock variant="Bold" size="32" />
                  <p>Overtime Management</p>
                </span>
              </span>
            </h2>
          </div>
          <p className="text-sm">
            The Total Leave feature ensures comprehensive tracking of all
            employee leave records.
          </p>
        </div> */}

        <div className="z-1 sticky top-0 bg-white dark:bg-background">
          {/* <DatePickerWithRange
            className="absolute left-[35%] top-9 w-[280px] items-center justify-center px-3 py-2.5 text-sm dark:text-white"
            value={date}
            onValueChange={handleDateChange}
          /> */}
          {/* Table component to display leave data */}
          <UserClient
            listType={{ uid: overtimeData, type: 'otms' }}
            isLoadingFetchData={isLoadingFetchData}
            setIsReload={() => {}}
            refreshData={() => {
              if (activeTab !== 'overtime') return;
              if (date?.start && date?.end && isValidDateRange(date)) {
                handleDataChange({
                  startDate: formatDateValueToYYYYMMDD(date.start),
                  endDate: formatDateValueToYYYYMMDD(date.end),
                  dvsn_CD: selectedDepartmentCode
                });
              }
            }}
            onDateChange={handleDateChange}
            dateValue={date ?? defaultRange}
            onDepartmentChange={handleDepartmentChange}
            selectedDepartmentCodeProp={selectedDepartmentCode}
            onTabChange={handleTabChange}
            statusCounts={statusCounts}
          />
        </div>
      </div>
    </div>
  );
}
