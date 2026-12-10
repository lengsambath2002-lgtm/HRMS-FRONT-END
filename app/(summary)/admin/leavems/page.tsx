'use client';

import { leaveManagementList, showToast } from '@/backend/leaveManage';
import { UserClient } from '@/components/tables/user-tables/client';
import { useCallback, useState } from 'react';
import { DateValue, parseAbsoluteToLocal } from '@internationalized/date';
import { RangeValue } from '@nextui-org/react';
import { refreshLeavePendingCount } from '@/lib/deviceRefresh';
import {
  isValidDateRange,
  formatDateValueToYYYYMMDD,
  getApiErrorMessage
} from '@/lib/dateRangeUtils';
import { useDebouncedDateRangeEffect } from '@/hooks/useDebouncedDateRangeEffect';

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
const formatDate = (date: DateValue): string => {
  const year = date.year;
  const month = String(date.month).padStart(2, '0'); // Month is 0-indexed
  const day = String(date.day).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function Page() {
  const [leaveRequest, setLeaveRequest] = useState<any>([]);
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
  const [activeTab, setActiveTab] = useState<string>('leave'); // Track active tab

  // Do NOT restore department from localStorage on mount — after refresh we show "All Departments"
  // so the dropdown label matches the unfiltered data.

  const handleTabChange = (tabName: string) => {
    setActiveTab(tabName);
    // Don't clear department code on tab change - keep it in localStorage
    // setSelectedDepartmentCode('');
  };

  const handleDepartmentChange = (departmentCode: string) => {
    setSelectedDepartmentCode(departmentCode);
    // if (activeTab !== 'leave') return;
    // if (date?.start && date?.end && isValidDateRange(date)) {
    //   setIsisLoadingFetchData(true);
    //   handleDataChange({
    //     startDate: formatDateValueToYYYYMMDD(date.start),
    //     endDate: formatDateValueToYYYYMMDD(date.end),
    //     dvsn_CD: departmentCode
    //   });
    // }
  };

  const resetData = useCallback(() => {
    setLeaveRequest([]);
    setTotalElement(undefined);
    setStatusCounts({
      All: 0,
      Request: 0,
      Pending: 0,
      Accepted: 0,
      Rejected: 0
    });
  }, []);

  const fetchData = useCallback(() => {
    if (activeTab !== 'leave' || !date?.start || !date?.end) return;
    handleDataChange({
      startDate: formatDateValueToYYYYMMDD(date.start),
      endDate: formatDateValueToYYYYMMDD(date.end),
      dvsn_CD: selectedDepartmentCode
    });
  }, [date, activeTab, selectedDepartmentCode]);

  useDebouncedDateRangeEffect(date, fetchData, resetData, {
    isReady: activeTab === 'leave',
    debounceMs: 400,
    deps: [selectedDepartmentCode]
  });

  const handleDateChange = (newRange: any) => {
    if (newRange?.start && newRange?.end) {
      setDate(newRange);
      refreshLeavePendingCount({ start: newRange.start, end: newRange.end });
    } else {
      setDate(undefined);
      refreshLeavePendingCount();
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
        size: totalElements || 50,
        sort: 'DESC'
      },
      dvsn_CD: dvsn_CD
    };

    try {
      const response: any = await leaveManagementList(request);
      // console.log('response', response);
      const transformedData = response?.data?.payload?.data?.map(
        (item: any, index: any) => {
          // Extract manager information from approver array
          const manager1 =
            item.approver &&
            Array.isArray(item.approver) &&
            item.approver.length > 0
              ? item.approver[0].fullName || item.approver[0].name || ''
              : '';

          const manager2 =
            item.approver &&
            Array.isArray(item.approver) &&
            item.approver.length > 1
              ? item.approver[1].fullName || item.approver[1].name || ''
              : '';

          // Get manager approval/rejection status
          const managerApproved = item.managerApproved || [];
          const managerRejected = item.managerRejected || [];

          // Determine status for manager1
          let manager1Status = null;
          if (item.approver && item.approver.length > 0) {
            const manager1BizplayId = item.approver[0].bizplayId;
            if (managerApproved.includes(manager1BizplayId)) {
              manager1Status = 'ACCEPTED';
            } else if (managerRejected.includes(manager1BizplayId)) {
              manager1Status = 'REJECTED';
            }
          }

          // Determine status for manager2
          let manager2Status = null;
          if (item.approver && item.approver.length > 1) {
            const manager2BizplayId = item.approver[1].bizplayId;
            if (managerApproved.includes(manager2BizplayId)) {
              manager2Status = 'ACCEPTED';
            } else if (managerRejected.includes(manager2BizplayId)) {
              manager2Status = 'REJECTED';
            }
          }
          // Use status directly from API (backend handles status calculation)
          const overallStatus = item.status;
          return {
            ...item,
            status: overallStatus, // Use calculated status
            internalId: item.user?.internal_id || '-',
            leaveType: item.leaveType?.name,
            id: { ...item.user, staticId: index + 1 },
            leaveId: item.id,
            staticId: index + 1,
            // Map approver data to manager1 and manager2 fields for UI display
            manager1: manager1,
            manager2: manager2,
            manager1Status: manager1Status,
            manager2Status: manager2Status,
            file: item.file || null
          };
        }
      );

      const updateData = transformedData.map((itemleaveTypeId: any) => {
        switch (itemleaveTypeId.leaveTypeId) {
          case 'SICK_LEAVE':
            return { ...itemleaveTypeId, leaveTypeId: 'Sick Leave' };
          case 'SPECIAL_LEAVE':
            return { ...itemleaveTypeId, leaveTypeId: 'Special leave' };
          case 'ANNUAL_LEAVE':
            return { ...itemleaveTypeId, leaveTypeId: 'Annual leave' };
          case 'MATERNITY_LEAVE':
            return { ...itemleaveTypeId, leaveTypeId: 'Maternity leave' };
          case 'WORK_RELATED_LEAVE':
            return { ...itemleaveTypeId, leaveTypeId: 'Work related leave' };
          default:
            return itemleaveTypeId;
        }
      });

      setLeaveRequest(updateData);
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
      showToast(getApiErrorMessage(error, 'Error fetching leave requests'));
      // console.error(`Error fetching get all leave request management:`, error);
    } finally {
      setIsisLoadingFetchData(false);
    }
  };
  const refreshData = () => {
    if (activeTab !== 'leave') return;
    if (date?.start && date?.end && isValidDateRange(date)) {
      handleDataChange({
        startDate: formatDateValueToYYYYMMDD(date.start),
        endDate: formatDateValueToYYYYMMDD(date.end),
        dvsn_CD: selectedDepartmentCode
      });
    }
  };
  return (
    <>
      <div className="custom-scroll h-full overflow-y-auto">
        <div className="space-y-4 px-5 pt-5">
          {/* <div className="w-[53%] items-center justify-between rounded-[10px] bg-white p-10 px-10 dark:bg-[#222222] dark:text-white">
            <div className="flex items-center justify-between space-y-2">
              <h2 className="mb-3 text-center text-2xl font-bold sm:text-3xl">
                <span className="gradient-text mr-2">
                  <span className="flex items-center space-x-3 text-[#596AF4] dark:text-[#596AF4]">
                    <UserMinus variant="Bold" size="24" />
                    <p>Leave Management</p>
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
              listType={{ uid: leaveRequest, type: 'leavems' }}
              isLoadingFetchData={isLoadingFetchData}
              setIsReload={() => {}}
              refreshData={refreshData}
              dateValue={date ?? defaultRange}
              onDateChange={handleDateChange}
              onDepartmentChange={handleDepartmentChange}
              selectedDepartmentCodeProp={selectedDepartmentCode}
              onTabChange={handleTabChange}
              statusCounts={statusCounts}
            />
          </div>
        </div>
      </div>
    </>
  );
}
