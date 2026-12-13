'use client';

import { ScrollArea } from '@/components/ui/scroll-area';
import { UserClient } from '@/features/summary/components/details/client';
import React, { useEffect, useState, useMemo } from 'react';
import {
  getLeaveAllBalances,
  initializeLeaveBalance,
  deleteLeaveBalanceByYear
} from '@/features/leave/api/leaveBalances';
import {
  Input,
  Button,
  Select,
  SelectItem,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { DatePickerDemo } from '@/components/datecustom/datepickerdemo';
import { format } from 'date-fns';
// import { showToast } from '@/features/leave/api/leaveManage';

// Format date function - uses January 1st of the selected year
const formatDateValue = (date: Date | undefined): string => {
  if (!date) return '';

  const year = date.getFullYear();
  // Use January 1st as default date when only year is selected
  const month = 1;
  const day = 1;

  return `${year}-${month < 10 ? '0' + month : month}-${
    day < 10 ? '0' + day : day
  }`;
};

// Generate years array (from 2020 to current year + 5)
const generateYears = (): number[] => {
  const currentYear = new Date().getFullYear();
  const startYear = 2020;
  const endYear = currentYear + 5;
  const years: number[] = [];
  for (let year = endYear; year >= startYear; year--) {
    years.push(year);
  }
  return years;
};

// Convert years to items format for NextUI Select
const getYearItems = () => {
  return generateYears().map((year) => ({
    key: year.toString(),
    label: year.toString(),
    value: year.toString()
  }));
};

export default function LeaveBalancesView({
  searchQueryProp,
  setSearchQueryProp,
  selectedYearProp,
  handleYearChangeProp,
  isInitializeModalOpenProp,
  setIsInitializeModalOpenProp,
  selectedDateProp,
  onDataChange,
  departmentCode
}: {
  searchQueryProp?: string;
  setSearchQueryProp?: (value: string) => void;
  selectedYearProp?: number;
  handleYearChangeProp?: (year: number) => void;
  isInitializeModalOpenProp?: boolean;
  setIsInitializeModalOpenProp?: (value: boolean) => void;
  selectedDateProp?: Date | undefined;
  onDataChange?: (data: any[]) => void;
  departmentCode?: string;
} = {}) {
  const [isLoadingFetchData, setIsisLoadingFetchData] = useState<boolean>(true);
  const [dataList, setDataList] = useState<any[]>([]);
  const [filteredDataList, setFilteredDataList] = useState<any[]>([]);
  // const [selectedDate, setSelectedDate] = useState<DateValue>(
  //   getCurrentDateValue()
  // );

  const currentYear = new Date().getFullYear();
  // Use prop if provided, otherwise use internal state
  const [internalSelectedYear, setInternalSelectedYear] =
    useState<number>(currentYear);
  const selectedYear =
    selectedYearProp !== undefined ? selectedYearProp : internalSelectedYear;
  const setSelectedYear = handleYearChangeProp || setInternalSelectedYear;

  // Use prop if provided, otherwise use internal state
  const [internalSelectedDate, setInternalSelectedDate] = useState<
    Date | undefined
  >(
    new Date(selectedYear, 0, 1) // January 1st of the selected year
  );
  const selectedDate =
    selectedDateProp !== undefined ? selectedDateProp : internalSelectedDate;

  // Use prop if provided, otherwise use internal state
  const [internalSearchQuery, setInternalSearchQuery] = useState<string>('');
  const searchQuery =
    searchQueryProp !== undefined ? searchQueryProp : internalSearchQuery;
  const setSearchQuery = setSearchQueryProp || setInternalSearchQuery;
  const [itemsPerPage, setItemsPerPage] = useState<any>('');
  // Use prop if provided, otherwise use internal state
  const [internalIsInitializeModalOpen, setInternalIsInitializeModalOpen] =
    useState<boolean>(false);
  const isInitializeModalOpen =
    isInitializeModalOpenProp !== undefined
      ? isInitializeModalOpenProp
      : internalIsInitializeModalOpen;
  const setIsInitializeModalOpen =
    setIsInitializeModalOpenProp || setInternalIsInitializeModalOpen;
  const [initializeYear, setInitializeYear] = useState<number>(
    new Date().getFullYear()
  );
  const [isInitializing, setIsInitializing] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [initializedYears, setInitializedYears] = useState<Set<number>>(
    new Set()
  );

  // Memoize year items
  const yearItems = useMemo(() => {
    return getYearItems();
  }, []);

  // Handle year selection change
  const handleYearChange = (year: number) => {
    if (typeof setSelectedYear === 'function') {
      setSelectedYear(year);
    }
    // Create a date with January 1st of the selected year
    // Only update internal date if not controlled by prop
    if (selectedDateProp === undefined) {
      const newDate = new Date(year, 0, 1);
      setInternalSelectedDate(newDate);
    }
  };

  // Update selectedDate when selectedYear changes (from prop) - only if not controlled by prop
  useEffect(() => {
    if (selectedDateProp === undefined && selectedYearProp !== undefined) {
      const newDate = new Date(selectedYearProp, 0, 1);
      setInternalSelectedDate(newDate);
    }
  }, [selectedYearProp, selectedDateProp]);

  useEffect(() => {
    const filterDate = formatDateValue(selectedDate);
    // Only call API if we have a valid date
    if (filterDate) {
      handleLeaveBalance(filterDate, itemsPerPage);
    }
  }, [selectedDate, itemsPerPage, departmentCode]);

  useEffect(() => {
    // Filter data based on search query
    if (searchQuery.trim() === '') {
      setFilteredDataList(dataList);
    } else {
      const filtered = dataList.filter((item) =>
        `${item.fullName}`.toLowerCase().includes(searchQuery.toLowerCase())
      );
      setFilteredDataList(filtered);
    }
  }, [searchQuery, dataList]);

  // Pass filtered data to parent component for download functionality
  useEffect(() => {
    if (onDataChange && typeof onDataChange === 'function') {
      onDataChange(filteredDataList);
    }
  }, [filteredDataList, onDataChange]);

  const handleLeaveBalance = async (filterDate: any, pageSize: number) => {
    // Don't make API call if filterDate is empty
    if (!filterDate || filterDate.trim() === '') {
      console.warn('Filter date is required but not provided');
      return;
    }

    setIsisLoadingFetchData(true);
    const requestBody = {
      filterDate,
      dvsn_CD: departmentCode || undefined,
      pageable: {
        page: 0,
        size: 200,
        sort: 'ASC'
      }
    };
    try {
      const response = await getLeaveAllBalances(requestBody);
      if ('data' in response && response.data?.payload) {
        const mappedData = response.data.payload.map(
          mapApiResponseToCustomFormat
        );
        setDataList(mappedData);

        // Check if year is initialized (has data)
        const year = new Date(filterDate).getFullYear();
        if (mappedData.length > 0) {
          setInitializedYears((prev) => new Set(prev).add(year));
        } else {
          setInitializedYears((prev) => {
            const newSet = new Set(prev);
            newSet.delete(year);
            return newSet;
          });
        }
      } else {
        // showToast(`Error fetching leave balance data: ${response}`);
        console.error('Unexpected API Response Format:', response);
        // If no data, year is not initialized
        const year = new Date(filterDate).getFullYear();
        setInitializedYears((prev) => {
          const newSet = new Set(prev);
          newSet.delete(year);
          return newSet;
        });
      }
    } catch (error) {
      // showToast(`Error fetching leave balance data: ${error}`);
      console.error('Error fetching leave balance data:', error);
    } finally {
      setIsisLoadingFetchData(false);
    }
  };

  const mapApiResponseToCustomFormat = (apiResponse: any) => {
    const {
      internalId,
      userId,
      subordinateName,
      hiredDate,
      position,
      leaveBalanceSummary
    } = apiResponse;
    return {
      internalId: internalId || '-',
      uid: userId,
      fullName: subordinateName || '-',
      hiredDate: hiredDate || '-',
      position: position || '-',
      leaveBalanceSummary
    };
  };

  const handleInitializeLeaveBalance = async () => {
    if (!initializeYear || initializeYear < 2000 || initializeYear > 2100) {
      toast.error('Please enter a valid year');
      return;
    }

    setIsInitializing(true);
    try {
      const response = await initializeLeaveBalance(initializeYear);
      toast.success('Leave balance initialized successfully');
      // Mark year as initialized
      setInitializedYears((prev) => new Set(prev).add(initializeYear));
      // Close modal after success
      setIsInitializeModalOpen(false);
      // Optionally refresh the data after initialization
      const filterDate = formatDateValue(selectedDate);
      if (filterDate) {
        handleLeaveBalance(filterDate, itemsPerPage);
      }
    } catch (error: any) {
      const errorMessage =
        error?.response?.data?.message ||
        error?.message ||
        'Failed to initialize leave balances';
      toast.error(errorMessage);
      console.error('Error initializing leave balances:', error);
    } finally {
      setIsInitializing(false);
    }
  };

  const handleDeleteLeaveBalance = async () => {
    if (!initializeYear || initializeYear < 2000 || initializeYear > 2100) {
      toast.error('Please enter a valid year');
      return;
    }

    setIsDeleting(true);
    try {
      const response = await deleteLeaveBalanceByYear(initializeYear);
      toast.success('Leave balance deleted successfully');
      // Mark year as not initialized
      setInitializedYears((prev) => {
        const newSet = new Set(prev);
        newSet.delete(initializeYear);
        return newSet;
      });
      // Refresh the data after deletion
      const filterDate = formatDateValue(selectedDate);
      if (filterDate) {
        handleLeaveBalance(filterDate, itemsPerPage);
      }
    } catch (error: any) {
      const errorMessage =
        error?.response?.data?.message ||
        error?.message ||
        'Failed to delete leave balances';
      toast.error(errorMessage);
      console.error('Error deleting leave balances:', error);
    } finally {
      setIsDeleting(false);
    }
  };

  // Check if selected year is initialized
  const isYearInitialized = initializedYears.has(initializeYear);

  // Check initialization status when modal opens or year changes
  useEffect(() => {
    if (isInitializeModalOpen && initializeYear) {
      // Check if year is initialized by fetching data for that year
      const checkDate = new Date(initializeYear, 0, 1);
      const filterDate = formatDateValue(checkDate);
      if (filterDate) {
        // Make a quick check by fetching data
        getLeaveAllBalances({
          filterDate,
          pageable: {
            page: 0,
            size: 1,
            sort: 'ASC'
          }
        })
          .then((response) => {
            if ('data' in response && response.data?.payload) {
              const hasData = response.data.payload.length > 0;
              if (hasData) {
                setInitializedYears((prev) =>
                  new Set(prev).add(initializeYear)
                );
              } else {
                setInitializedYears((prev) => {
                  const newSet = new Set(prev);
                  newSet.delete(initializeYear);
                  return newSet;
                });
              }
            }
          })
          .catch(() => {
            // On error, assume not initialized
            setInitializedYears((prev) => {
              const newSet = new Set(prev);
              newSet.delete(initializeYear);
              return newSet;
            });
          });
      }
    }
  }, [isInitializeModalOpen, initializeYear]);

  return (
    <>
      <div className="">
        <div className="z-1 sticky top-0 bg-white dark:bg-background">
          {/* UserClient Component */}
          <UserClient
            listType={{ uid: filteredDataList, type: 'leavebalances' }}
            isLoadingFetchData={isLoadingFetchData}
            setIsReload={() => {}}
            refreshData={() => {
              const filterDate = formatDateValue(selectedDate);
              if (filterDate) {
                handleLeaveBalance(filterDate, itemsPerPage);
              }
            }}
          />
        </div>
      </div>

      {/* Initialize Leave Balance Modal */}
      <Modal
        isOpen={isInitializeModalOpen}
        onOpenChange={setIsInitializeModalOpen}
        size="sm"
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader className="flex flex-col gap-1">
                Initialize Leave Balance
              </ModalHeader>
              <ModalBody>
                <div className="flex flex-col gap-4">
                  <Select
                    size="sm"
                    items={yearItems}
                    selectedKeys={new Set([initializeYear.toString()])}
                    onSelectionChange={(keys) => {
                      const selectedKey = Array.from(keys)[0] as string;
                      if (selectedKey) {
                        setInitializeYear(parseInt(selectedKey));
                      }
                    }}
                    // label="Select Year"
                    placeholder="Choose a year"
                    variant="bordered"
                    classNames={{
                      trigger: 'border rounded-lg',
                      value: 'text-black '
                    }}
                  >
                    {(item) => (
                      <SelectItem key={item.key} textValue={item.label}>
                        {item.label}
                      </SelectItem>
                    )}
                  </Select>
                </div>
              </ModalBody>
              <ModalFooter>
                {isYearInitialized && (
                  <Button
                    color="danger"
                    size="sm"
                    onPress={handleDeleteLeaveBalance}
                    isLoading={isDeleting}
                    disabled={isDeleting || isInitializing}
                    className="bg-red-600 text-white"
                  >
                    {isDeleting ? 'Deleting...' : 'Delete'}
                  </Button>
                )}
                <Button
                  size="sm"
                  className="border text-black"
                  variant="bordered"
                  onPress={onClose}
                  disabled={isInitializing || isDeleting}
                >
                  Cancel
                </Button>
                <Button
                  color="primary"
                  size="sm"
                  onPress={handleInitializeLeaveBalance}
                  isLoading={isInitializing}
                  isDisabled={isInitializing || isDeleting || isYearInitialized}
                  disabled={isInitializing || isDeleting || isYearInitialized}
                  className={`${
                    isYearInitialized
                      ? 'cursor-not-allowed bg-gray-400 opacity-50'
                      : 'bg-[#596AF4]'
                  } text-white`}
                >
                  {isInitializing
                    ? 'Initializing...'
                    : isYearInitialized
                    ? 'Initialized'
                    : 'Initialize'}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );
}
