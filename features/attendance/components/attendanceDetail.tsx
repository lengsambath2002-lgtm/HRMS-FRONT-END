'use client';
import { tx } from '@/lib/i18n/tableKm';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import React, { useEffect, useState, useMemo, useCallback } from 'react';
import BreadCrumb from '@/components/breadcrumb';
import { Note, FilterSearch } from 'iconsax-react';
import { getUserAttendanceDetail } from '@/features/attendance/api/attendances';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import {
  Calendar as CalendarIcon,
  Search as LucideSearch,
  Filter as LucideFilter,
  Check,
  EditIcon
} from 'lucide-react';
import { downloadExcel } from '@/lib/api/excel';
import { usePhone } from '@/lib/device';
import { subMonths, isWeekend } from 'date-fns';
import UpdateWorkHoursModal from '@/features/schedule/components/UpdateWorkHoursModal';
import {
  Button,
  Input,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Dropdown,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem,
  Tooltip
} from '@nextui-org/react';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';
import { ChevronDownIconbold } from '@/components/tables/table/ChevronDownIcon';
import { DatePickerWithRange } from '@/components/datecustom/calendar';
import { DateRange } from 'react-day-picker';
import { DateValue, parseAbsoluteToLocal } from '@internationalized/date';
import { DateRangePicker } from '@nextui-org/react';
import { RangeValue } from '@react-types/shared';
import Image from 'next/image';
import no_data from '@/public/no_data.svg';
import { Clock } from 'lucide-react';
import { Pagination } from '@/components/pagination/Pagination';
import { SearchIcon } from '@/components/tables/table/SearchIcon';
import {
  isValidDateRange,
  formatDateValueToYYYYMMDD,
  getApiErrorMessage
} from '@/lib/dateRangeUtils';
import { useDebouncedDateRangeEffect } from '@/hooks/useDebouncedDateRangeEffect';
import toast from 'react-hot-toast';

// Function to format DateValue as YYYY-MM-DD
const formatDateValue = (dateValue: DateValue): string => {
  const year = dateValue.year;
  const month = String(dateValue.month).padStart(2, '0');
  const day = String(dateValue.day).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Function to convert Date to DateValue
const convertDateToDateValue = (date: Date): DateValue => {
  const isoString = date.toISOString().split('T')[0];
  return parseAbsoluteToLocal(`${isoString}T00:00:00Z`);
};

const formatTimeToHHMM = (timeStr: string) => {
  if (!timeStr || timeStr === '00:00:00' || timeStr === '0') return '-';
  const [h, m] = timeStr.split(':');
  const hour = parseInt(h, 10);
  const minute = m;
  return `${hour.toString().padStart(2, '0')}:${minute}`;
};

// Format remark text from holiday and exception day similar to summary page
const formatRemarkDay = (holiday?: string, expDay?: string) => {
  const hasHoliday = Boolean(holiday && String(holiday).trim() !== '');
  const hasExpDay = Boolean(expDay && String(expDay).trim() !== '');
  const remark1 = hasHoliday ? `Holiday(${holiday})` : '';
  const remark2 = hasExpDay ? `${expDay}` : '';
  if (remark1 && remark2) return `${remark1}, ${remark2}`;
  return remark1 || remark2 || '';
};

export default function AttendanceDetail({
  param,
  initialDateRange
}: {
  param: { empl_id: string };
  initialDateRange?: { from: Date | undefined; to: Date | undefined };
}) {
  const phone = usePhone();
  const loginId = param?.empl_id;

  // Create the back link with URL parameters
  const getBackLink = () => {
    if (initialDateRange?.from && initialDateRange?.to) {
      const formatDate = (date: Date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };
      const fromDate = formatDate(initialDateRange.from);
      const toDate = formatDate(initialDateRange.to);
      return `/admin/attms?from=${fromDate}&to=${toDate}`;
    }
    return '/admin/attms';
  };
  const [searchValue, setSearchValue] = useState('');
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Date state using DateValue format for modern DateRangePicker
  const today = new Date();
  const oneMonthAgo = subMonths(today, 1);

  // Convert initial date range to DateValue format
  const initialDateValue =
    initialDateRange?.from && initialDateRange?.to
      ? {
          start: convertDateToDateValue(initialDateRange.from),
          end: convertDateToDateValue(initialDateRange.to)
        }
      : {
          start: convertDateToDateValue(oneMonthAgo),
          end: convertDateToDateValue(today)
        };

  const defaultRange = initialDateValue;
  const [date, setDate] = useState<typeof initialDateValue | undefined>(
    initialDateValue
  );
  const { t } = useI18n();
  const [attendanceData, setAttendanceData] = useState<any[]>([]);
  // weekends and holidays with no check-in are left out; say so when that empties the list
  const [hiddenOff, setHiddenOff] = useState(0);
  const [isLoadingFetchData, setIsLoadingFetchData] = useState(false);
  const [userFullName, setUserFullName] = useState<string>('');
  const [userInternalId, setUserInternalId] = useState<string>('');
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [selectedAttendance, setSelectedAttendance] = useState<any>(null);
  const [attendanceFilter, setAttendanceFilter] = useState<string>('ALL');
  // Redux state for user roles
  const reduxUserRoles = useSelector(
    (state: RootState) => state.usersLMS.userRole
  );

  // Check role function
  const hasRole = (role: string) => {
    return reduxUserRoles && reduxUserRoles.includes(role);
  };

  // Check if user is admin
  const isAdmin = hasRole('HR_ADMIN');

  const statusOptions = [
    { uid: 'All', name: 'All' },
    { uid: 'Missed Check In', name: 'Missed Check In' },
    { uid: 'Late Check In', name: 'Late Check In' },
    { uid: 'Missed Check Out', name: 'Missed Check Out' },
    { uid: 'Early Check Out', name: 'Early Check Out' },
    { uid: 'Normal', name: 'Normal' }
  ];

  // Use a Set for NextUI multi-select
  // const allStatusKeys = new Set(statusOptions.map((s) => s.uid));
  // const [selectedKeys, setSelectedKeys] = useState<Set<string>>(allStatusKeys);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(
    new Set([
      'All',
      'Missed Check In',
      'Late Check In',
      'Missed Check Out',
      'Early Check Out',
      'Normal'
    ])
  );
  const mapAttendanceFilterToApi = (filterLabel: string) => {
    switch (filterLabel) {
      case '5min-15min':
        return 'LT15';
      case '15min-1h':
        return '15TO60';
      case '>1h':
        return 'GT60';
      case 'Missed in / out':
        return 'MISS_BOTH';
      default:
        return undefined;
    }
  };

  const resetData = useCallback(() => {
    setAttendanceData([]);
  }, []);

  const fetchData = useCallback(async () => {
    if (!loginId || !date?.start || !date?.end) return;
    setIsLoadingFetchData(true);
    try {
      const request = {
        loginId: String(loginId),
        startDate: formatDateValueToYYYYMMDD(date.start),
        endDate: formatDateValueToYYYYMMDD(date.end),
        filter: mapAttendanceFilterToApi(attendanceFilter)
      };
      const response = await getUserAttendanceDetail(request);
      const attendances = response?.data?.payload || [];

      const filteredAttendances = attendances
        .filter((item: any) => {
          if (!item?.date) return false;
          const isWknd = isWeekend(new Date(item.date));
          const isHoliday =
            item.holiday !== '' &&
            item.holiday !== null &&
            item.holiday !== undefined;
          const noCheckIn =
            item.checkIn === null ||
            item.checkIn === undefined ||
            item.checkIn === '';
          const noCheckOut =
            item.checkOut === null ||
            item.checkOut === undefined ||
            item.checkOut === '';
          if ((isWknd || isHoliday) && noCheckIn && noCheckOut) return false;
          return true;
        })
        .sort((a: any, b: any) => {
          const dateA = new Date(a.date);
          const dateB = new Date(b.date);
          return dateB.getTime() - dateA.getTime();
        });

      setAttendanceData(filteredAttendances);
      setHiddenOff(attendances.length - filteredAttendances.length);
      // the name comes with every row, hidden ones too: show it even when the list is empty
      if (attendances.length > 0) {
        setUserFullName(attendances[0]?.fullName || '');
        setUserInternalId(attendances[0]?.internalId || '');
      }
    } catch (error: any) {
      setAttendanceData([]);
      toast.error(
        getApiErrorMessage(error, 'Error fetching attendance detail')
      );
    } finally {
      setIsLoadingFetchData(false);
    }
  }, [loginId, date, attendanceFilter]);

  useDebouncedDateRangeEffect(date, fetchData, resetData, {
    isReady: Boolean(loginId),
    debounceMs: 400,
    deps: [loginId, attendanceFilter]
  });

  // Search handler
  const onSearchChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setSearchValue(e.target.value);
      setPage(1);
    },
    []
  );

  // Filtered data (useMemo for performance)
  const filteredData = useMemo(() => {
    return attendanceData.filter((item) => {
      const matchesSearch =
        item.fullName?.toLowerCase().includes(searchValue.toLowerCase()) ||
        item.internalId?.toLowerCase().includes(searchValue.toLowerCase()) ||
        item.date?.toLowerCase().includes(searchValue.toLowerCase());

      // Convert Set to Array for filtering
      const statusFilterArray = Array.from(selectedKeys);

      // If no filters selected, show all data
      if (statusFilterArray.length === 0) {
        return false;
      }

      // Determine check-in and check-out status based on 0/1 values
      let checkInStatus = 'Normal';
      let checkOutStatus = 'Normal';

      // Determine check-in status based on missIn and lateIn values
      if (item.missIn === 1) {
        checkInStatus = 'Missed Check In';
      } else if (item.lateIn === 1) {
        checkInStatus = 'Late Check In';
      }

      // Determine check-out status based on missOut and earlyOut values
      if (item.missOut === 1) {
        checkOutStatus = 'Missed Check Out';
      } else if (item.earlyOut === 1) {
        checkOutStatus = 'Early Check Out';
      }

      // Check if any status matches the filter
      const matchesStatus =
        statusFilterArray.includes('All') ||
        statusFilterArray.includes(checkInStatus) ||
        statusFilterArray.includes(checkOutStatus);

      return matchesSearch && matchesStatus;
    });
  }, [attendanceData, searchValue, selectedKeys]);

  // Pagination (useMemo for performance)
  const pages = useMemo(
    () => Math.ceil(filteredData.length / rowsPerPage),
    [filteredData.length, rowsPerPage]
  );
  const hasData = filteredData.length > 0;

  const items = useMemo(() => {
    const start = (page - 1) * rowsPerPage;
    const end = start + rowsPerPage;
    return filteredData.slice(start, end);
  }, [page, filteredData, rowsPerPage]);

  const months = [
    'jan',
    'feb',
    'mar',
    'apr',
    'may',
    'jun',
    'jul',
    'aug',
    'sep',
    'oct',
    'nov',
    'dec'
  ];
  // Download filtered data
  const handleDownload = () => {
    // Generate filename with date range
    let fileName = 'attendance_detail.xlsx';
    if (date?.start && date?.end) {
      const formatDateToLocal = (dateValue: DateValue) => {
        const day = String(dateValue.day).padStart(2, '0');
        const month = months[dateValue.month - 1];
        const year = dateValue.year;
        return `${day} ${month} ${year}`;
      };
      const fromDate = formatDateToLocal(date.start);
      const toDate = formatDateToLocal(date.end);
      fileName = `Attendance_detail_${fromDate}~${toDate}.xlsx`;
    }

    const downloadData = filteredData.map((item: any) => ({
      EMPLOYEE: item.fullName || 'N/A',
      DATE: item.date || 'N/A',
      'WORK TIME':
        item.startTime && item.endTime
          ? `${formatTimeToHHMM(item.startTime)}~${formatTimeToHHMM(
              item.endTime
            )}`
          : '-',
      'CHECK IN': item.checkIn || '-',
      'CHECK OUT': item.checkOut || '-',
      'LATE IN': item.lateIn ?? '-',
      'MISS IN': item.missIn ?? '-',
      'EARLY OUT': item.earlyOut ?? '-',
      'MISS OUT': item.missOut ?? '-',
      'LATE TIME': item.lateTime === '00:00:00' ? '-' : item.lateTime || '-',
      'EARLY OUT TIME':
        item.earlyOutTime === '00:00:00' ? '-' : item.earlyOutTime || '-',
      REMARK: formatRemarkDay(item.holiday, item.expDay)
    }));
    downloadExcel(downloadData, fileName);
  };

  // Items per page handlers
  const handleSelect = (value: number, label = value.toString()) => {
    setRowsPerPage(value);
    setPage(1);
    setDropdownOpen(false);
  };

  // Capitalize Helper
  function capitalize(str: string) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  // Handle opening work hours update modal
  const handleUpdateWorkHours = (attendance: any) => {
    setSelectedAttendance({
      id: attendance.id,
      date: attendance.date,
      fullName: attendance.fullName,
      startTime: attendance.startTime,
      endTime: attendance.endTime,
      scanTimeIn: attendance.scanTimeIn,
      scanTimeOut: attendance.scanTimeOut
    });
    setIsUpdateModalOpen(true);
  };

  // Handle modal close
  const handleCloseModal = () => {
    setIsUpdateModalOpen(false);
    setSelectedAttendance(null);
  };

  // Handle successful update - refresh data
  const handleUpdateSuccess = () => {
    // Refresh the attendance data
    if (loginId && date?.start && date?.end) {
      const fetchData = async () => {
        setIsLoadingFetchData(true);
        try {
          const request = {
            loginId: String(loginId),
            startDate: formatDateValue(date.start),
            endDate: formatDateValue(date.end),
            filter: mapAttendanceFilterToApi(attendanceFilter)
          };
          const response = await getUserAttendanceDetail(request);
          const attendances = response?.data?.payload || [];

          const filteredAttendances = attendances
            .filter((item: any) => {
              if (!item?.date) return false;
              const isWknd = isWeekend(new Date(item.date));
              const noCheckIn =
                item.checkIn === null ||
                item.checkIn === undefined ||
                item.checkIn === '';
              const noCheckOut =
                item.checkOut === null ||
                item.checkOut === undefined ||
                item.checkOut === '';
              if (isWknd && noCheckIn && noCheckOut) return false;
              return true;
            })
            .sort((a: any, b: any) => {
              const dateA = new Date(a.date);
              const dateB = new Date(b.date);
              return dateB.getTime() - dateA.getTime();
            });

          setAttendanceData(filteredAttendances);
          setHiddenOff(attendances.length - filteredAttendances.length);
        } catch (error) {
        } finally {
          setIsLoadingFetchData(false);
        }
      };
      fetchData();
    }
  };

  // Status filter handler
  const handleOnSelectChange = (keys: any) => {
    const newKeys = new Set<string>(Array.from(keys).map((key) => String(key)));

    // If "All" is being selected
    if (newKeys.has('All') && !selectedKeys.has('All')) {
      // Select all statuses
      setSelectedKeys(
        new Set<string>([
          'All',
          'Missed Check In',
          'Late Check In',
          'Missed Check Out',
          'Early Check Out',
          'Normal'
        ])
      );
    }
    // If "All" is being deselected or no keys selected
    else if (!newKeys.has('All') && selectedKeys.has('All')) {
      // Deselect all statuses
      setSelectedKeys(new Set<string>());
    }
    // If individual status is being selected/deselected
    else if (!newKeys.has('All')) {
      // If all individual statuses are selected, also select "All"
      const allStatuses = [
        'Missed Check In',
        'Late Check In',
        'Missed Check Out',
        'Early Check Out',
        'Normal'
      ];
      const hasAllIndividual = allStatuses.every((status) =>
        newKeys.has(status)
      );

      if (hasAllIndividual) {
        setSelectedKeys(new Set<string>(['All', ...allStatuses]));
      } else {
        setSelectedKeys(newKeys);
      }
    }
    // If "All" is already selected and individual status is being deselected
    else if (newKeys.has('All') && selectedKeys.has('All')) {
      // Remove "All" and keep only the individual selections
      newKeys.delete('All');
      setSelectedKeys(newKeys);
    }
    // Handle case when all selections are cleared
    else if (newKeys.size === 0) {
      setSelectedKeys(new Set<string>());
    }
  };

  const handleAttendanceFilterChange = (filter: string) => {
    if (filter === attendanceFilter) return;
    setAttendanceFilter(filter);
    setPage(1);
    setAttendanceData([]);
    setIsLoadingFetchData(true);
  };

  return (
    <div className="custom-scroll h-full overflow-y-auto">
      <div className="flex-grow">
        <div className="z-1 sticky top-0 bg-white px-5 pb-2 pt-4 dark:bg-background">
          <div className="bg-white dark:bg-background">
            {/* Breadcrumb */}
            <div className="flex items-center justify-between">
              <BreadCrumb
                root={{
                  title: tx('Team attendance'),
                  link: getBackLink()
                }}
                items={[
                  {
                    title: userInternalId
                      ? `${userFullName} (${userInternalId})`
                      : `${userFullName}`,
                    // the current page (not clickable); /admin/attms/profile does not exist
                    link: getBackLink()
                  }
                ]}
              />
            </div>
            {/* Header */}
            <div className="flex">
              {/* Search */}
              <div className="flex flex-1 flex-col gap-1 space-y-3">
                <div className="w-[50%]">
                  <div className="flex items-center gap-3">
                    <Input
                      isClearable
                      placeholder={tx('Search...')}
                      aria-label={tx('Search...')}
                      variant="bordered"
                      classNames={{
                        base: 'max-w-full',
                        inputWrapper: 'h-7 min-h-7 border rounded-lg'
                      }}
                      value={searchValue}
                      onClear={() => setSearchValue('')}
                      onChange={onSearchChange}
                      startContent={<SearchIcon />}
                    />
                  </div>
                </div>
              </div>
              <div className="flex ">
                {/* Date Range Picker */}
                <DateRangePicker
                  className="right-72 z-30 w-[270px] rounded-[8px] border-[#E4E4E7] bg-transparent px-2.5 text-center text-sm dark:text-white"
                  classNames={{
                    inputWrapper: 'h-7 min-h-7 border',
                    helperWrapper: '!min-h-0 !p-0 h-0 overflow-hidden',
                    errorMessage: '!hidden'
                  }}
                  errorMessage=""
                  fullWidth
                  visibleMonths={2}
                  granularity="day"
                  variant="bordered"
                  value={(date ?? defaultRange) as any}
                  onChange={(newRange: any) => {
                    if (newRange?.start && newRange?.end) {
                      setDate(newRange);
                    } else {
                      setDate(undefined);
                    }
                  }}
                />
                {/* Filter Button */}
                <Dropdown>
                  <DropdownTrigger className="hidden sm:flex">
                    <Button
                      className="h-7 bg-white dark:bg-transparent dark:text-white"
                      startContent={
                        <FilterSearch
                          variant="Bold"
                          size="16"
                          color="#596AF4"
                        />
                      }
                      endContent={
                        <ChevronDownIconbold className="text-small" />
                      }
                      variant="flat"
                    >
                      {tx('Filter')}
                    </Button>
                  </DropdownTrigger>

                  <DropdownMenu
                    disallowEmptySelection
                    aria-label={tx('Table Columns')}
                    closeOnSelect={false}
                    selectedKeys={selectedKeys}
                    selectionMode="multiple"
                    onSelectionChange={handleOnSelectChange}
                  >
                    {statusOptions.map((status) => (
                      <DropdownItem key={status.uid} className="capitalize">
                        {tx(capitalize(status.name))}
                      </DropdownItem>
                    ))}
                  </DropdownMenu>
                </Dropdown>
                {/* Download Button (Excel is a computer task: not on phones) */}
                <Button
                  aria-label={tx('Export Excel')}
                  className={`z-20 h-7 bg-white text-black dark:bg-transparent dark:text-white ${
                    phone ? 'hidden' : ''
                  }`}
                  onClick={handleDownload}
                >
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    width="36px"
                    height="36px"
                  >
                    <path
                      fill="#169154"
                      d="M29,6H15.744C14.781,6,14,6.781,14,7.744v7.259h15V6z"
                    />
                    <path
                      fill="#18482a"
                      d="M14,33.054v7.202C14,41.219,14.781,42,15.743,42H29v-8.946H14z"
                    />
                    <path
                      fill="#0c8045"
                      d="M14 15.003H29V24.005000000000003H14z"
                    />
                    <path fill="#17472a" d="M14 24.005H29V33.055H14z" />
                    <g>
                      <path
                        fill="#29c27f"
                        d="M42.256,6H29v9.003h15V7.744C44,6.781,43.219,6,42.256,6z"
                      />
                      <path
                        fill="#27663f"
                        d="M29,33.054V42h13.257C43.219,42,44,41.219,44,40.257v-7.202H29z"
                      />
                      <path
                        fill="#19ac65"
                        d="M29 15.003H44V24.005000000000003H29z"
                      />
                      <path fill="#129652" d="M29 24.005H44V33.055H29z" />
                    </g>
                    <path
                      fill="#0c7238"
                      d="M22.319,34H5.681C4.753,34,4,33.247,4,32.319V15.681C4,14.753,4.753,14,5.681,14h16.638 C23.247,14,24,14.753,24,15.681v16.638C24,33.247,23.247,34,22.319,34z"
                    />
                    <path
                      fill="#fff"
                      d="M9.807 19L12.193 19 14.129 22.754 16.175 19 18.404 19 15.333 24 18.474 29 16.123 29 14.013 25.07 11.912 29 9.526 29 12.719 23.982z"
                    />
                  </svg>{' '}
                </Button>
              </div>
            </div>
            <div className="flex w-full items-center justify-between gap-2 pt-2">
              <div className="flex h-7 items-center gap-0 rounded-lg border border-gray-200 px-2 shadow-md dark:border-gray-700">
                {[
                  'ALL',
                  '5min-15min',
                  '15min-1h',
                  '>1h',
                  'Missed in / out'
                ].map((filter) => (
                  <React.Fragment key={filter}>
                    <button
                      onClick={() => {
                        handleAttendanceFilterChange(filter);
                      }}
                      className={`cursor-pointer px-2 py-1 text-[11px] font-normal transition-colors ${
                        attendanceFilter === filter
                          ? 'font-semibold text-[#596AF4]'
                          : 'text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
                      }`}
                    >
                      {tx(filter)}
                    </button>
                    {filter !== 'Missed in / out' && (
                      <span className="text-gray-300 dark:text-gray-600">
                        |
                      </span>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
          <div className="space-y-4">
            <div className="sticky-header-table custom-scroll mt-2 rounded-lg rounded-lg border border-gray-300 shadow-sm">
              <Table
                aria-label={tx('User Attendance Table')}
                isHeaderSticky
                removeWrapper
                classNames={{
                  th: 'first:px-3 first:rounded-none last:rounded-none px-3 text-start py-0.5 h-8 text-[12px] text-start bg-table-header whitespace-nowrap',
                  thead: '[&>tr]:first:rounded-none [&>tr]:first:shadow-none',
                  td: 'first:px-3 px-3 text-start'
                }}
                className="w-full"
                bottomContentPlacement="outside"
                selectedKeys={selectedKeys}
                isStriped
                bottomContent={
                  isLoadingFetchData ? (
                    // table rows while the days load (the header stays above)
                    <Loading className="divide-y divide-gray-100 dark:divide-gray-800">
                      {Array.from({ length: 8 }).map((_, r) => (
                        <div
                          key={r}
                          className="flex items-center gap-6 px-3 py-3"
                        >
                          {Array.from({ length: 8 }).map((_, c) => (
                            <Skeleton
                              key={c}
                              className={
                                c === 0
                                  ? 'h-4 flex-1'
                                  : 'h-4 max-w-[70%] flex-1'
                              }
                            />
                          ))}
                        </div>
                      ))}
                    </Loading>
                  ) : (
                    <></>
                  )
                }
              >
                <TableHeader>
                  <TableColumn>{tx('DATE')}</TableColumn>
                  <TableColumn>{tx('DAY OF WEEK')}</TableColumn>
                  <TableColumn>{tx('WORK TIME')}</TableColumn>
                  <TableColumn>{tx('CHECK IN')}</TableColumn>
                  <TableColumn>{tx('CHECK OUT')}</TableColumn>
                  <TableColumn>{tx('LATE IN')}</TableColumn>
                  <TableColumn>{tx('MISS IN')}</TableColumn>
                  <TableColumn>{tx('EARLY OUT')}</TableColumn>
                  <TableColumn>{tx('MISS OUT')}</TableColumn>
                  <TableColumn>{tx('LATE TIME')}</TableColumn>
                  <TableColumn>{tx('EARLY OUT TIME')}</TableColumn>
                  <TableColumn>{tx('REASON')}</TableColumn>
                  <TableColumn>{tx('REMARK DAY')}</TableColumn>
                  <TableColumn>{isAdmin ? tx('ACTIONS') : ''}</TableColumn>
                </TableHeader>

                <TableBody
                  emptyContent={
                    !isLoadingFetchData && !hasData ? (
                      <div className="my-24 flex flex-col items-center justify-center">
                        <Image
                          width={150}
                          height={150}
                          alt="No Record"
                          src={no_data}
                        />
                        <p>
                          {hiddenOff > 0
                            ? t('my.emptyPeriod')
                            : tx('No results available')}
                        </p>
                        {hiddenOff > 0 && (
                          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                            {t('my.offHidden')}
                          </p>
                        )}
                      </div>
                    ) : null
                  }
                >
                  {items?.map((item, index) => (
                    <TableRow
                      className={
                        index % 2 === 0
                          ? 'bg-white dark:bg-background'
                          : 'bg-gray-50 dark:bg-muted/20'
                      }
                      key={item.loginId || index}
                    >
                      <TableCell className="whitespace-nowrap">
                        {item.date || '-'}
                      </TableCell>
                      <TableCell
                        className={`${
                          item.dayOfWeek === 'SUNDAY' ||
                          item.dayOfWeek === 'SATURDAY'
                            ? 'text-red-500'
                            : ''
                        }`}
                      >
                        {item.dayOfWeek ? tx(item.dayOfWeek) : '-'}
                      </TableCell>
                      <TableCell>
                        {item.startTime && item.endTime
                          ? `${formatTimeToHHMM(
                              item.startTime
                            )}~${formatTimeToHHMM(item.endTime)}`
                          : '-'}
                      </TableCell>
                      {/* <TableCell>{item.endWorkTime || '-'}</TableCell> */}
                      <TableCell>{item.checkIn || '-'}</TableCell>
                      <TableCell>{item.checkOut || '-'}</TableCell>
                      <TableCell>{item.lateIn ?? '-'}</TableCell>
                      <TableCell>{item.missIn ?? '-'}</TableCell>
                      <TableCell>{item.earlyOut ?? '-'}</TableCell>
                      <TableCell>{item.missOut ?? '-'}</TableCell>
                      <TableCell>
                        {item.lateTime === '00:00:00'
                          ? '-'
                          : item.lateTime || '-'}
                      </TableCell>
                      <TableCell>
                        {item.earlyOutTime === '00:00:00'
                          ? '-'
                          : item.earlyOutTime || '-'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        {item.reason || '-'}
                      </TableCell>
                      <TableCell
                        className={
                          item.holiday || item.expDay
                            ? 'font-medium text-red-500'
                            : ''
                        }
                      >
                        {formatRemarkDay(item.holiday, item.expDay)}
                      </TableCell>
                      <TableCell>
                        {isAdmin ? (
                          <div className="flex items-center gap-2">
                            <Tooltip
                              content="Update attendance"
                              placement="top"
                            >
                              <Button
                                isIconOnly
                                size="sm"
                                variant="light"
                                className="text-gray-600 hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400"
                                onClick={() => handleUpdateWorkHours(item)}
                              >
                                <EditIcon className="h-4 w-4" />
                              </Button>
                            </Tooltip>
                          </div>
                        ) : (
                          <></>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      </div>
      <div className="sticky bottom-0 z-10 flex items-center justify-center gap-2 bg-white px-2 py-2 pb-6 pt-3 dark:bg-background">
        {/* {bottomContentV2} */}
        <Pagination
          page={page}
          pages={pages}
          rowsPerPage={rowsPerPage}
          totalRecords={filteredData.length}
          setPage={setPage}
          onRowsPerPageChange={handleSelect}
        />
      </div>

      {/* Work Hours Update Modal */}
      <UpdateWorkHoursModal
        isOpen={isUpdateModalOpen}
        onClose={handleCloseModal}
        attendanceData={selectedAttendance}
        onSuccess={handleUpdateSuccess}
      />
    </div>
  );
}
