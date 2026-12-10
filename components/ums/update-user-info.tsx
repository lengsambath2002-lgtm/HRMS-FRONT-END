'use client';
import { Label } from '@/components/ui/label';
import { parseDate } from '@internationalized/date';
import {
  updateUserInformation,
  createHours,
  getAllWorkHours,
  getAllWorkTypes,
  AssignRole
} from '@/backend/userManage';
import { AssignRoleAdmin, RemoveAdmin } from '@/backend/ihttp';
import { PlusIcon } from '@/components/tables/table/PlusIcon';
import {
  Button,
  DatePicker,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  Input,
  ModalHeader,
  Select,
  SelectItem,
  Spinner
} from '@nextui-org/react';
import { DateValue } from '@react-types/datepicker';
import { useState, useRef } from 'react';
import * as React from 'react';
import { Selection } from '@react-types/shared';
import debounce from 'lodash.debounce';
import toast from 'react-hot-toast';
import { ScrollArea } from '@/components/ui/scroll-area';
import { getAssetPath } from '@/lib/utils';
import TimePicker from '@/components/ui/time-picker';
import { Loader2 } from 'lucide-react';

interface UpdateUserDialogProps {
  isOpen: boolean;
  onClose: () => void; // Explicitly define onClose as a function returning void
  userInfo: any;
  leaveBalance: any;
  departments: Array<any>;
  managers: Array<any>;
  allManagers: Array<any>;
  allRole: Array<any>;
  allContract: Array<any>;
  onSuccess: () => void; // Add this callback prop to call listUserMoreDetail after update
  userType: any;
}

interface WorkType {
  id: number;
  workType: string;
  [key: string]: any;
}

const UpdateUserDialog: React.FC<UpdateUserDialogProps> = ({
  isOpen,
  onClose,
  userInfo,
  leaveBalance,
  departments,
  managers,
  allManagers,
  allRole,
  allContract,
  onSuccess,
  userType
}) => {
  const isUserRequest = userType === 'user_request';

  // Prevent modal close when clicking inside
  const handleContentClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  const [isLoading, setIsLoading] = useState(false);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [formErrors, setFormErrors] = useState({
    // hiredDate: false,
    // contract: false,
    // firstManager: false,
    // workHour: false
  });
  const validateFields = () => {
    const hasAtLeastOneManager = !!selectedFirstManagerId;

    const errors = {
      // hiredDate: !selectedDate,
      // contract: !selectedContractId,
      // firstManager: !hasAtLeastOneManager,
      // workHour: !workHour || workHour.trim() === ''
    };

    setFormErrors(errors);

    // Check for date overlap errors
    const hasDateOverlaps = Object.values(dateValidationErrors).some(
      (error) => error
    );

    // Check for invalid date range errors
    const hasInvalidDateRanges = Object.values(invalidDateRangeErrors).some(
      (error) => error
    );

    return (
      !Object.values(errors).includes(true) &&
      !hasDateOverlaps &&
      !hasInvalidDateRanges
    );
  };
  // Styles for the date picker
  const stylesDatePicker = {
    selectorButton: ['hover:text-primary'],
    popoverContent: 'right-0 transform translate-x-[15px] w-auto border'
  };

  const stylesDateInput = {
    base: '!h-8 !min-h-8] !max-h-8 text-base focus:outline-none focus:ring-transparent focus:ring-0 dark:focus:ring-0',
    label: ['!text-primary'],
    inputWrapper: [
      'border',
      '!h-8', // Force height
      '!min-h-8',
      '!max-h-8',
      'rounded-lg', // Moderate border radius
      'px-4' // Adjust padding
    ]
  };

  // Styles for the input fields
  const stylesInput = {
    base: 'max-w-full',
    inputWrapper: 'border-1 rounded-lg h-8 min-h-8 dark:text-white'
  };

  const stylesSelectInput = {
    trigger: 'border rounded-lg h-8 px-4',
    value: 'text-gray',
    selectorIcon: 'text-gray-600 w-5 h-5',
    listbox: 'p-2 shadow-lg rounded-sm [&_svg]:hidden'
  };

  // For store data in DataPicker
  // Convert initial date to DateValue format
  const [selectedDate, setSelectedDate] = useState<DateValue | null>(
    userInfo.hiredDate ? parseDate(userInfo.hiredDate.split('T')[0]) : null // Format as YYYY-MM-DD
  );

  // For store data in select Department
  const [selectedDepartmentId, setSelectedDepartmentId] = useState(
    userInfo.department?.id || null
  );

  // Add state to track the currently selected department name for display
  const [displayDepartmentName, setDisplayDepartmentName] = useState(
    departments.find((dept) => dept.id === userInfo.department?.id)?.name ||
      userInfo.department?.name ||
      'Select Department'
  );

  // Handle the change in the selected department
  const handleSelectDepartmentChange = (keys: Selection) => {
    let selectedId;

    // Determine the selected ID
    if (keys instanceof Set) {
      selectedId = Array.from(keys)[0]; // Get the first selected item from the Set
    } else if (typeof keys === 'string') {
      selectedId = keys; // Single string selection
    } else {
      return; // Exit if the keys are neither a Set nor a string
    }

    // Find the selected department by ID
    const newDepartment = departments.find(
      (dept) => String(dept.id) === String(selectedId)
    );

    if (newDepartment) {
      // Update selected department ID and name
      setSelectedDepartmentId(newDepartment.id);
      setDisplayDepartmentName(newDepartment.name);
    }
  };

  // Converts date-like values to yyyy-mm-dd format
  function formatDate(date: any): string {
    if (!date) return '';
    // Handle CalendarDate/DateValue from react-aria
    if (
      typeof date === 'object' &&
      'year' in date &&
      'month' in date &&
      'day' in date
    ) {
      const y = (date as any).year;
      const m = String((date as any).month).padStart(2, '0');
      const d = String((date as any).day).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    // Handle string input like 2024-01-01T...
    if (typeof date === 'string') {
      return (date.split && date.split('T')[0]) || '';
    }
    // Handle native Date
    if (date instanceof Date) {
      if (isNaN(date.getTime())) return '';
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    // Fallback attempt
    const coerced = new Date(date);
    if (isNaN(coerced.getTime())) return '';
    const y = coerced.getFullYear();
    const m = String(coerced.getMonth() + 1).padStart(2, '0');
    const d = String(coerced.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /* For store data in Select First Manager */
  const [selectedFirstManagerId, setSelectedFirstManagerId] = useState(
    managers[0]?.id || null
  );

  // Add state to track the currently selected First manager name for display
  const [displayFirstManagerName, setDisplayFirstManagerName] = useState(
    managers?.length
      ? allManagers.find((mng) => mng?.id === managers[0]?.id)?.name ||
          managers[0]?.name
      : 'Select First Manager'
  );

  // Handle the change in the selected department
  const handleSelectFirstManagerChange = (keys: Selection) => {
    let selectedManagerId;

    // Determine the selected ID
    if (keys instanceof Set) {
      selectedManagerId = Array.from(keys)[0]; // Get the first selected item from the Set
    } else if (typeof keys === 'string') {
      selectedManagerId = keys; // Single string selection
    } else {
      return; // Exit if the keys are neither a Set nor a string
    }

    // Find the selected department by ID
    const newManager = allManagers.find(
      (mng) => String(mng.id) === String(selectedManagerId)
    );

    if (newManager) {
      // Update selected manager ID and name
      setSelectedFirstManagerId(newManager.id);
      setDisplayFirstManagerName(newManager.name);
    }
  };

  /* For store data in Select Second Manager */
  const [selectedSecondManagerId, setSelectedSecondManagerId] = useState(
    managers[1]?.id || null
  );

  // Add state to track the currently selected First manager name for display
  const [displaySecondManagerName, setDisplaySecondManagerName] = useState(
    managers?.length
      ? allManagers.find((mng) => mng?.id === managers[1]?.id)?.name ||
          managers[1]?.name
      : 'Select Second Manager'
  );

  // Handle the change in the selected department
  const handleSelectSecondManagerChange = (keys: Selection) => {
    let selectedManagerId;

    // Determine the selected ID
    if (keys instanceof Set) {
      selectedManagerId = Array.from(keys)[0]; // Get the first selected item from the Set
    } else if (typeof keys === 'string') {
      selectedManagerId = keys; // Single string selection
    } else {
      return; // Exit if the keys are neither a Set nor a string
    }

    // Find the selected department by ID
    const newManager = allManagers.find(
      (mng) => String(mng.id) === String(selectedManagerId)
    );

    if (newManager) {
      // Update selected manager ID and name
      setSelectedSecondManagerId(newManager.id);
      setDisplaySecondManagerName(newManager.name);
    }
  };

  // Initialize user role key and value
  const roleLabels: Record<string, string> = {
    HR_ADMIN: 'HR',
    MANAGER_ADMIN: 'Manager',
    USER: 'User'
  };

  // Map user role key and value
  const listAllRole = allRole.map((role) => ({
    key: role,
    label: roleLabels[role] || role
  }));

  // For store data for the selected role (single select)
  const [selectedRole, setSelectedRole] = useState(
    userInfo?.roles?.length > 0 ? userInfo.roles[0] : 'USER'
  );
  // Add a helper to check if CEO role is present
  const isCEO = selectedRole === 'CEO';

  // Display for the selected role
  const [displayRole, setDisplayRole] = useState<string>(() => {
    // Check if userInfo and roles exist first
    if (userInfo?.roles?.length > 0) {
      // Use roleLabels mapping directly
      return roleLabels[userInfo.roles[0]] || userInfo.roles[0];
    }
    return roleLabels.USER; // Default fallback
  });

  // Handle the change in the selected role
  const handleSelectRoleChange = (keys: Selection) => {
    if (keys instanceof Set) {
      // Convert Set to Array for easier handling
      const selectedKeys = Array.from(keys) as string[];

      // Ensure at least one role is selected
      if (selectedKeys.length === 0) {
        // If trying to deselect all, keep the current role or default to USER
        const defaultSelection = selectedRole || 'USER';
        setSelectedRole(defaultSelection);

        const roleObj = listAllRole.find((r) => r.key === defaultSelection);
        setDisplayRole(roleObj ? roleObj.label : defaultSelection);
        return;
      }

      // Normal case - update with the new selection (take the first one for single select)
      const newRole = selectedKeys[0];
      setSelectedRole(newRole);

      // Update display role with the corresponding label
      setDisplayRole(roleLabels[newRole] || newRole);
    }
  };

  /* For store data in Select Contract */
  const [selectedContractId, setSelectedContractId] = useState(
    userInfo?.contract?.id || null
  );

  // Add state to track the currently selected contract name for display
  const [displayContractName, setDisplayContractName] = useState(
    (Array.isArray(allContract) ? allContract : []).find(
      (cnt) => cnt?.id === userInfo?.contract?.id
    )?.name ||
      userInfo?.contract?.name ||
      'Select Contract'
  );

  // Handle the change in the selected contract
  const handleSelectContractChange = (keys: Selection) => {
    let selectedId;

    // Determine the selected ID
    if (keys instanceof Set) {
      selectedId = Array.from(keys)[0]; // Get the first selected item from the Set
    } else if (typeof keys === 'string') {
      selectedId = keys; // Single string selection
    } else {
      return; // Exit if the keys are neither a Set nor a string
    }

    // Find the selected contract by ID
    const newContract = allContract.find(
      (cnt) => String(cnt.id) === String(selectedId)
    );

    if (newContract) {
      // Update selected contract ID and name
      setSelectedContractId(newContract.id);
      setDisplayContractName(newContract.name);
    }
  };

  // For store data organization ID
  const [organizationId, setOrganizationId] = useState(
    userInfo?.department?.organization?.id || null
  );

  // For store data annual leave available ID
  const [annualLeaveAvailable, setAnnualLeaveAvailable] = useState(
    leaveBalance?.annual_leave_available || null
  );

  // For store data remark
  const [remark, setRemark] = useState(userInfo?.remark || null);
  const [reason, setReason] = useState(userInfo?.reason || null);
  const [fullName, setFullName] = useState(userInfo?.fullName || null);
  const [khmerName, setKhmerName] = useState(userInfo?.khmerName || null);
  const [koreanName, setKoreanName] = useState(userInfo?.koreanName || null);
  const [phone, setPhone] = useState(userInfo?.phone || null);
  const [position, setPosition] = useState(userInfo?.position || null);
  const [email, setEmail] = useState(userInfo?.email || null);
  const [internalId, setInternalId] = useState(userInfo?.internalId || null);
  const [workHour, setWorkHour] = useState(
    userInfo?.default_work_hour
      ? `${userInfo.default_work_hour.startWorkTime}-${userInfo.default_work_hour.endWorkTime}`
      : ''
  );
  const [dateOfBirth, setDateOfBirth] = useState<DateValue | null>(() => {
    if (
      userInfo.dateOfBirth &&
      userInfo.dateOfBirth !== 'N/A' &&
      !isNaN(new Date(userInfo.dateOfBirth).getTime())
    ) {
      return parseDate(userInfo.dateOfBirth.split('T')[0]);
    }
    return null;
  });

  // Start date and end date for leave balance period
  const [startDate, setStartDate] = useState<DateValue | null>(() => {
    // Try to get from userInfo, otherwise return null
    if (
      userInfo.startDate &&
      userInfo.startDate !== 'N/A' &&
      !isNaN(new Date(userInfo.startDate).getTime())
    ) {
      return parseDate(userInfo.startDate.split('T')[0]);
    }
    // Return null if no startDate in userInfo
    return null;
  });

  const [endDate, setEndDate] = useState<DateValue | null>(() => {
    // Try to get from userInfo, otherwise return null
    if (
      userInfo.endDate &&
      userInfo.endDate !== 'N/A' &&
      !isNaN(new Date(userInfo.endDate).getTime())
    ) {
      return parseDate(userInfo.endDate.split('T')[0]);
    }
    // Return null if no endDate in userInfo
    return null;
  });
  const [gender, setGender] = useState(userInfo?.gender || null);
  const [edu, setEdu] = useState(userInfo?.edu || null);
  const [topikLevel, setTopikLevel] = useState(userInfo?.topikLevel || null);

  const topikLevelOptions = [
    { key: 'LEVEL_1', label: 'Level 1' },
    { key: 'LEVEL_2', label: 'Level 2' },
    { key: 'LEVEL_3', label: 'Level 3' },
    { key: 'LEVEL_4', label: 'Level 4' },
    { key: 'LEVEL_5', label: 'Level 5' },
    { key: 'LEVEL_6', label: 'Level 6' },
    { key: 'NONE', label: 'None' }
  ];

  const handleTopikLevelChange = (keys: Selection) => {
    if (keys instanceof Set) {
      const selectedKey = Array.from(keys)[0] as string;
      setTopikLevel(selectedKey);
    }
  };

  // Work hour options state
  const [workHourOptions, setWorkHourOptions] = useState<
    Array<{ key: string; label: string; id?: number }>
  >([]);

  // Pending new work hour when user fills custom (create on Save)
  const [pendingNewWorkHour, setPendingNewWorkHour] = useState<{
    start: string;
    end: string;
    workHourSetId: number;
  } | null>(null);

  const [showCustomHourInput, setShowCustomHourInput] = useState(false);
  const [customStartHour, setCustomStartHour] = useState('');
  const [customEndHour, setCustomEndHour] = useState('');
  const [workTypes, setWorkTypes] = useState<WorkType[]>([]);
  const [selectedWorkType, setSelectedWorkType] = useState<string>('');
  const [isLoadingWorkTypes, setIsLoadingWorkTypes] = useState(false);
  const [showStartTimePicker, setShowStartTimePicker] = useState(false);
  const [showEndTimePicker, setShowEndTimePicker] = useState(false);

  // Normalize time format to ensure consistent comparison
  const normalizeTime = (time: string) => {
    if (!time) return '';
    // Ensure time is in HH:MM format
    const [hours, minutes] = time.split(':');
    return `${hours.padStart(2, '0')}:${minutes || '00'}`;
  };

  // Convert HH:MM to minutes since midnight
  const toMinutes = (time: string) => {
    const [h, m] = normalizeTime(time)
      .split(':')
      .map((n) => parseInt(n, 10));
    return h * 60 + m;
  };

  // Check at least 8 hours duration
  const isAtLeastEightHours = (start: string, end: string) => {
    const startMin = toMinutes(start);
    const endMin = toMinutes(end);
    return endMin - startMin >= 8 * 60; // 480 minutes
  };
  // Additional attendance exception rows (beyond the first/main row)
  const [extraAttendanceExceptions, setExtraAttendanceExceptions] = useState<
    Array<{
      id: string;
      reason: string;
      startDate: DateValue | null;
      endDate: DateValue | null;
      _isNew?: boolean; // Track if this is a new row
      _originalId?: string | null; // Store original ID for updates
      _deleted?: boolean; // Track if this row should be deleted
    }>
  >([]);

  // Track main row state
  const [mainExceptionId, setMainExceptionId] = useState<string | null>(null);
  const [originalMainData, setOriginalMainData] = useState<{
    startDate: string;
    endDate: string;
    reason: string;
  } | null>(null);
  const [mainRowDeleted, setMainRowDeleted] = useState(false);

  // Format work type
  const formatWorkType = (workType: string) => {
    if (!workType) return '';
    // Replace underscores and hyphens with spaces, then capitalize first letter of each word
    return workType
      .replace(/[_-]/g, ' ')
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  };

  // Load work types
  const loadWorkTypes = async () => {
    setIsLoadingWorkTypes(true);
    try {
      const response = await getAllWorkTypes();
      const workTypesData = response?.payload || response?.data || [];
      const mappedWorkTypes = workTypesData.map((item: any) => ({
        id: item.id,
        workType: item.workType,
        hourSets: item.hourSets || [],
        ...item
      }));
      setWorkTypes(mappedWorkTypes);
    } catch (error) {
      toast.error('Failed to load work types');
    } finally {
      setIsLoadingWorkTypes(false);
    }
  };

  // Fetch work hours when component loads
  React.useEffect(() => {
    const fetchWorkHours = async () => {
      try {
        const response = await getAllWorkHours();

        if (response && response.payload && Array.isArray(response.payload)) {
          const formattedOptions = response.payload.map((hour: any) => {
            const startTime = hour.startWorkTime || '';
            const endTime = hour.endWorkTime || '';
            return {
              key: `${startTime}-${endTime}`,
              label: `${startTime} - ${endTime}`,
              id: hour.id
            };
          });
          setWorkHourOptions(formattedOptions);
        }
      } catch (error) {
        // Fallback to default options if API fails
        setWorkHourOptions([
          { key: '7:00-16:00', label: '7:00 - 16:00' },
          { key: '8:00-17:00', label: '8:00 - 17:00' },
          { key: '9:00-18:00', label: '9:00 - 18:00' },
          { key: '10:00-19:00', label: '10:00 - 19:00' }
        ]);
      }
    };

    fetchWorkHours();
    loadWorkTypes();
  }, []);

  // Prefill Attendance Exception from userInfo when dialog opens
  React.useEffect(() => {
    if (!isOpen) return;
    const src = Array.isArray((userInfo as any)?.attendanceExceptions)
      ? (userInfo as any).attendanceExceptions
      : Array.isArray((userInfo as any)?.attExceptions)
      ? (userInfo as any).attExceptions
      : [];
    const exceptions: any[] = Array.isArray(src) ? src : [];

    if (exceptions.length > 0) {
      const first = exceptions[0];

      // Set main row data
      setReason(first?.reason || '');
      setStartDate(
        first?.startDate
          ? parseDate(String(first.startDate).split('T')[0])
          : null
      );
      setEndDate(
        first?.endDate ? parseDate(String(first.endDate).split('T')[0]) : null
      );

      // Track main row original state
      setMainExceptionId(first?.id || null);
      setOriginalMainData({
        startDate: first?.startDate
          ? String(first.startDate).split('T')[0]
          : '',
        endDate: first?.endDate ? String(first.endDate).split('T')[0] : '',
        reason: first?.reason || ''
      });

      // Set extra rows with proper tracking
      const extras = exceptions.slice(1).map((ex, idx) => ({
        id: `row-${idx + 1}`,
        reason: ex?.reason || '',
        startDate: ex?.startDate
          ? (parseDate(String(ex.startDate).split('T')[0]) as any)
          : null,
        endDate: ex?.endDate
          ? (parseDate(String(ex.endDate).split('T')[0]) as any)
          : null,
        _isNew: false, // These are existing rows
        _originalId: ex?.id || null // Store the original ID for updates
      }));
      setExtraAttendanceExceptions(extras);
    } else {
      // No existing exceptions
      setMainExceptionId(null);
      setOriginalMainData(null);
      setExtraAttendanceExceptions([]);
    }
    setDateValidationErrors({ main: false });
    setInvalidDateRangeErrors({ main: false });
  }, [isOpen, userInfo]);

  // Validation function to check for overlapping date ranges
  const hasOverlappingDates = (
    newStartDate: DateValue | null,
    newEndDate: DateValue | null,
    excludeId?: string
  ): boolean => {
    if (!newStartDate || !newEndDate) return false;

    const newStart = formatDate(newStartDate);
    const newEnd = formatDate(newEndDate);

    // Check if start date is after end date - this is invalid, not an overlap
    if (newStart > newEnd) return false;

    // Check overlap with main row
    if (startDate && endDate) {
      const mainStart = formatDate(startDate);
      const mainEnd = formatDate(endDate);

      if (excludeId !== 'main') {
        if (newStart <= mainEnd && newEnd >= mainStart) {
          return true;
        }
      }
    }

    // Check overlap with other extra rows
    for (const row of extraAttendanceExceptions) {
      if (row.id === excludeId) continue; // Skip the row being updated

      if (row.startDate && row.endDate) {
        const rowStart = formatDate(row.startDate);
        const rowEnd = formatDate(row.endDate);

        if (newStart <= rowEnd && newEnd >= rowStart) {
          return true;
        }
      }
    }

    return false;
  };

  // Validation function to check for invalid date ranges (start > end)
  const hasInvalidDateRange = (
    newStartDate: DateValue | null,
    newEndDate: DateValue | null
  ): boolean => {
    if (!newStartDate || !newEndDate) return false;

    const newStart = formatDate(newStartDate);
    const newEnd = formatDate(newEndDate);

    return newStart > newEnd;
  };

  // Validation state for date overlaps
  const [dateValidationErrors, setDateValidationErrors] = useState<{
    main: boolean;
    [key: string]: boolean;
  }>({ main: false });

  // Validation state for invalid date ranges
  const [invalidDateRangeErrors, setInvalidDateRangeErrors] = useState<{
    main: boolean;
    [key: string]: boolean;
  }>({ main: false });

  const addExtraAttendanceException = () => {
    setExtraAttendanceExceptions((prev) => {
      return [
        ...prev,
        {
          id: `row-${Date.now()}-${prev.length}`, // Use timestamp to ensure unique IDs
          reason: '',
          startDate: null,
          endDate: null,
          _isNew: true, // Mark as new row
          _originalId: null // No original ID for new rows
        }
      ];
    });
  };

  const updateExtraAttendanceException = (
    id: string,
    field: 'reason' | 'startDate' | 'endDate',
    value: any
  ) => {
    setExtraAttendanceExceptions((prev) => {
      const updatedRows = prev.map((row) => {
        if (row.id === id) {
          const updatedRow = { ...row, [field]: value };

          // Validate date overlap and invalid date range for this row
          if (field === 'startDate' || field === 'endDate') {
            const hasOverlap = hasOverlappingDates(
              updatedRow.startDate,
              updatedRow.endDate,
              id
            );
            const hasInvalidRange = hasInvalidDateRange(
              updatedRow.startDate,
              updatedRow.endDate
            );
            setDateValidationErrors((prev) => ({
              ...prev,
              [id]: hasOverlap
            }));
            setInvalidDateRangeErrors((prev) => ({
              ...prev,
              [id]: hasInvalidRange
            }));
          }

          return updatedRow;
        }
        return row;
      });

      return updatedRows;
    });
  };

  const removeExtraAttendanceException = (id: string) => {
    if (id === 'main') {
      // If there are extra rows, promote the first one to main row
      if (extraAttendanceExceptions.length > 0) {
        const firstExtraRow = extraAttendanceExceptions[0];

        // Move first extra row to main row
        setReason(firstExtraRow.reason);
        setStartDate(firstExtraRow.startDate);
        setEndDate(firstExtraRow.endDate);
        setMainExceptionId(firstExtraRow._originalId || null);

        // Remove the first extra row from the list
        setExtraAttendanceExceptions((prev) => prev.slice(1));

        // Clear validation errors for main row
        setDateValidationErrors((prev) => ({
          ...prev,
          main: false
        }));
        setInvalidDateRangeErrors((prev) => ({
          ...prev,
          main: false
        }));
      } else {
        // No extra rows, clear main row data and mark as deleted
        setReason('');
        setStartDate(null);
        setEndDate(null);
        setMainRowDeleted(true);

        // Clear validation errors for main row
        setDateValidationErrors((prev) => ({
          ...prev,
          main: false
        }));
        setInvalidDateRangeErrors((prev) => ({
          ...prev,
          main: false
        }));
      }
    } else {
      setExtraAttendanceExceptions((prev) => {
        // Immediately remove the row from the UI
        return prev.filter((row) => row.id !== id);
      });

      // Clear validation errors for removed row
      setDateValidationErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[id];
        return newErrors;
      });
      setInvalidDateRangeErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[id];
        return newErrors;
      });
    }
  };

  // Update main row date validation
  const updateMainRowDates = (
    field: 'startDate' | 'endDate',
    value: DateValue | null
  ) => {
    if (field === 'startDate') {
      setStartDate(value);
    } else {
      setEndDate(value);
    }

    // Validate main row dates
    const newStartDate = field === 'startDate' ? value : startDate;
    const newEndDate = field === 'endDate' ? value : endDate;

    const hasOverlap = hasOverlappingDates(newStartDate, newEndDate, 'main');

    const hasInvalidRange = hasInvalidDateRange(newStartDate, newEndDate);

    setDateValidationErrors((prev) => ({
      ...prev,
      main: hasOverlap
    }));

    setInvalidDateRangeErrors((prev) => ({
      ...prev,
      main: hasInvalidRange
    }));
  };

  const handleWorhHourChange = (keys: Selection) => {
    if (keys instanceof Set) {
      const selectedKey = Array.from(keys)[0] as string;
      if (selectedKey === 'add_custom') {
        setShowCustomHourInput(true);
        return;
      }
      setWorkHour(selectedKey);
      setShowCustomHourInput(false);
      const option = workHourOptions.find((o) => o.key === selectedKey);
      if (option?.id != null) {
        setPendingNewWorkHour(null);
        setCustomStartHour('');
        setCustomEndHour('');
        setSelectedWorkType('');
      }
    }
  };

  // Sync work hour + pending when user fills custom start/end/work type (Save does create)
  React.useEffect(() => {
    if (!customStartHour || !customEndHour) {
      if (pendingNewWorkHour) setPendingNewWorkHour(null);
      return;
    }
    const start = normalizeTime(customStartHour);
    const end = normalizeTime(customEndHour);
    const key = `${start}-${end}`;
    const existing = workHourOptions.find((o) => {
      const i = o.key.indexOf('-');
      if (i < 0) return false;
      const s = o.key.slice(0, i);
      const e = o.key.slice(i + 1);
      return `${normalizeTime(s)}-${normalizeTime(e)}` === key;
    });
    setWorkHour(key);
    if (existing?.id != null) {
      setPendingNewWorkHour(null);
    } else if (selectedWorkType) {
      setPendingNewWorkHour({
        start,
        end,
        workHourSetId: Number(selectedWorkType)
      });
    } else {
      setPendingNewWorkHour(null);
    }
  }, [customStartHour, customEndHour, selectedWorkType, workHourOptions]);

  // Close time pickers and custom hour overlay on outside click
  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (showCustomHourInput && !target.closest('.custom-hour-overlay')) {
        setShowCustomHourInput(false);
      }
      if (showStartTimePicker && !target.closest('.time-picker-start')) {
        setShowStartTimePicker(false);
      }
      if (showEndTimePicker && !target.closest('.time-picker-end')) {
        setShowEndTimePicker(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showCustomHourInput, showStartTimePicker, showEndTimePicker]);

  // Reset the display name as well to match the default ID
  const handleClickCancel = () => {
    setHasSubmitted(false);
    setSelectedDate(
      userInfo.hiredDate ? parseDate(userInfo.hiredDate.split('T')[0]) : null
    );
    setRemark(userInfo?.remark || null);
    setSelectedDepartmentId(userInfo.department?.id || null);
    // setOrganizationId(userInfo.department?.organization?.id || null);
    setSelectedFirstManagerId(managers[0]?.id || null);
    setSelectedSecondManagerId(managers[1]?.id || null);
    setAnnualLeaveAvailable(leaveBalance?.annual_leave_available || null);
    setSelectedRole(userInfo?.roles?.length > 0 ? userInfo.roles[0] : 'USER');
    setSelectedContractId(userInfo?.contract?.id || null);
    setReason(userInfo?.reason || null);
    // Don't reset Bizplay fields (fullName, email, phone, position) as they are read-only
    // setFullName(userInfo?.fullName || null);
    setKoreanName(userInfo?.koreanName || null);
    setKhmerName(userInfo?.khmerName || null);
    setGender(userInfo?.gender || null);
    setEdu(userInfo?.edu || null);
    setTopikLevel(userInfo?.topikLevel || null);
    if (
      userInfo.dateOfBirth &&
      !isNaN(new Date(userInfo.dateOfBirth).getTime())
    ) {
      setDateOfBirth(parseDate(userInfo.dateOfBirth.split('T')[0]));
    } else {
      setDateOfBirth(null);
    }

    // Reset start date and end date to original values
    if (
      userInfo.startDate &&
      userInfo.startDate !== 'N/A' &&
      !isNaN(new Date(userInfo.startDate).getTime())
    ) {
      setStartDate(parseDate(userInfo.startDate.split('T')[0]));
    } else {
      setStartDate(null);
    }

    if (
      userInfo.endDate &&
      userInfo.endDate !== 'N/A' &&
      !isNaN(new Date(userInfo.endDate).getTime())
    ) {
      setEndDate(parseDate(userInfo.endDate.split('T')[0]));
    } else {
      setEndDate(null);
    }
    // setPhone(userInfo?.phone || null);
    // setEmail(userInfo?.email || null);
    setInternalId(userInfo?.internalId || null);
    setWorkHour(
      userInfo?.default_work_hour
        ? `${userInfo.default_work_hour.startWorkTime}-${userInfo.default_work_hour.endWorkTime}`
        : ''
    );
    // Don't reset position as it's a Bizplay field
    // setPosition(userInfo?.position || null);
    // Reset the display name as well to match the default ID
    const defaultDept = departments.find(
      (dept) => dept.id === userInfo.department?.id
    );
    setDisplayDepartmentName(defaultDept?.name || 'Select Department');

    const defaultContract = allContract.find(
      (cnt) => cnt.id === userInfo?.contract?.id
    );
    setDisplayContractName(defaultContract?.name || 'Select Contract');

    // Map the role to its label
    setDisplayRole(roleLabels[userInfo.roles[0]] || 'Select Role');

    const defaultFirstManager = allManagers.find(
      (mng) => mng.id === managers[0]?.id
    );
    setDisplayFirstManagerName(
      defaultFirstManager?.name || 'Select First Manager'
    );

    const defaultSecondManager = allManagers.find(
      (mng) => mng.id === managers[1]?.id
    );
    setDisplaySecondManagerName(
      defaultSecondManager?.name || 'Select Second Manager'
    );

    setExtraAttendanceExceptions([]);
    setPendingNewWorkHour(null);
    setShowCustomHourInput(false);
    setCustomStartHour('');
    setCustomEndHour('');
    setSelectedWorkType('');
    setMainRowDeleted(false);
    // Clear validation errors
    setDateValidationErrors({ main: false });
    setInvalidDateRangeErrors({ main: false });
    onClose();
  };
  // Create exception data object
  const createExceptionData = (
    startDate: DateValue | null,
    endDate: DateValue | null,
    reason: string
  ) => ({
    startDate: formatDate(startDate),
    endDate: formatDate(endDate),
    reason: reason || ''
  });
  // Build attendance exceptions
  const attendanceExceptionsRequest = (() => {
    const exceptions: Array<any> = [];

    // Check if we have any new data to submit
    const hasMainRowData = startDate && endDate && reason;
    const hasExtraRowData = extraAttendanceExceptions.some(
      (row) => row.startDate && row.endDate && row.reason
    );

    if (hasMainRowData || hasExtraRowData) {
      // Add main row if it’s filled
      if (hasMainRowData) {
        const mainData = createExceptionData(startDate, endDate, reason);
        exceptions.push(mainData);
      }

      // Add extra rows
      extraAttendanceExceptions.forEach((row) => {
        if (row.startDate && row.endDate && row.reason) {
          const rowData = createExceptionData(
            row.startDate,
            row.endDate,
            row.reason
          );
          exceptions.push(rowData);
        }
      });
    }
    // If no new data → return empty
    return exceptions;
  })();
  // Data update to request body
  const updateUserInfoData = {
    hiredDate: formatDate(selectedDate),
    departmentId: selectedDepartmentId,
    organizationId: organizationId, // add this if needed
    contractId: selectedContractId,
    roles: [selectedRole],
    annualLeaveAvailable: annualLeaveAvailable,
    managerIds: [selectedFirstManagerId, selectedSecondManagerId].filter(
      Boolean
    ),
    remark: remark,
    topikLevel: topikLevel === 'NONE' ? null : topikLevel,
    internalId: internalId,
    edu: edu,
    khmerName: khmerName,
    koreanName: koreanName,
    gender: gender,
    dateOfBirth: formatDate(dateOfBirth),
    attendanceExceptions: attendanceExceptionsRequest
  };

  const requestUpdateUserInfo = async () => {
    setIsLoading(true);
    try {
      // New custom hour: create via API first so it exists; then update sends workHour string
      if (pendingNewWorkHour) {
        const pendingKey = `${pendingNewWorkHour.start}-${pendingNewWorkHour.end}`;
        if (pendingKey === workHour) {
          const createRes = await createHours({
            startWorkTime: pendingNewWorkHour.start,
            endWorkTime: pendingNewWorkHour.end,
            workHourSetId: pendingNewWorkHour.workHourSetId
          });
          if (createRes?.payload?.id == null) {
            toast.error('Failed to get created work hour ID');
            setIsLoading(false);
            return;
          }
          setPendingNewWorkHour(null);
          const freshWorkHours = await getAllWorkHours();
          if (
            freshWorkHours?.payload &&
            Array.isArray(freshWorkHours.payload)
          ) {
            setWorkHourOptions(
              freshWorkHours.payload.map((hour: any) => ({
                key: `${hour.startWorkTime}-${hour.endWorkTime}`,
                label: `${hour.startWorkTime} - ${hour.endWorkTime}`,
                id: hour.id
              }))
            );
          }
        }
      }

      const selectedOption = workHourOptions.find((o) => o.key === workHour);
      const isNewCustomWithoutWorkType =
        workHour &&
        workHour.includes('-') &&
        !selectedOption?.id &&
        !pendingNewWorkHour;
      if (isNewCustomWithoutWorkType) {
        toast.error('Please select work type for new custom work hour');
        setIsLoading(false);
        return;
      }

      // Backend expects workHour as string (e.g. "08:00-17:10"), not workHourId
      const payload: Record<string, any> = {
        ...updateUserInfoData,
        workHour: workHour || undefined
      };

      const currentRole = userInfo.roles?.[0];
      if (selectedRole !== currentRole) {
        AssignRole([userInfo.userId], selectedRole);
      }

      const response = await updateUserInformation(userInfo.id, payload);

      toast.success('User information updated successfully');
      onSuccess();
      onClose();
      return response;
    } catch (e: any) {
      toast.error(
        `Failed to update user information: ${
          e.response?.data?.message || e.message || 'Unknown error'
        }`
      );
      return e;
    } finally {
      setIsLoading(false);
    }
  };

  const hasChanges = () => {
    return (
      selectedDate?.toString() !== userInfo.hiredDate?.split('T')[0] ||
      selectedDepartmentId !== userInfo.department?.id ||
      remark !== (userInfo.remark || null) ||
      displayDepartmentName !==
        departments.find((dept) => dept.id === userInfo.department?.id)?.name ||
      selectedFirstManagerId !== (managers[0]?.id || null) ||
      selectedSecondManagerId !== (managers[1]?.id || null) ||
      selectedRole !== (userInfo.roles?.[0] || null) ||
      selectedContractId !== (userInfo.contract?.id || null) ||
      organizationId !== (userInfo.department?.organization?.id || null) ||
      annualLeaveAvailable !== (leaveBalance?.annual_leave_available || null) ||
      reason !== (userInfo.reason || null) ||
      dateOfBirth?.toString() !== userInfo.dateOfBirth?.split('T')[0] ||
      // Attendance exception and work hour changes
      formatDate(startDate) !==
        (userInfo.startDate &&
        userInfo.startDate !== 'N/A' &&
        !isNaN(new Date(userInfo.startDate).getTime())
          ? userInfo.startDate.split('T')[0]
          : '') ||
      formatDate(endDate) !==
        (userInfo.endDate &&
        userInfo.endDate !== 'N/A' &&
        !isNaN(new Date(userInfo.endDate).getTime())
          ? userInfo.endDate.split('T')[0]
          : '') ||
      workHour !==
        (userInfo.default_work_hour
          ? `${userInfo.default_work_hour.startWorkTime}-${userInfo.default_work_hour.endWorkTime}`
          : '') ||
      // Changes in extra attendance exceptions (new rows)
      extraAttendanceExceptions.some((row) =>
        Boolean(
          row.startDate ||
            row.endDate ||
            (row.reason && row.reason.trim() !== '')
        )
      ) ||
      // Exclude Bizplay fields (fullName, email, phone, position) from change detection
      // fullName !== (userInfo.fullName || null) ||
      koreanName !== (userInfo.koreanName || null) ||
      khmerName !== (userInfo.khmerName || null) ||
      gender !== (userInfo.gender || null) ||
      edu !== (userInfo.edu || null) ||
      topikLevel !== (userInfo.topikLevel || null) ||
      // phone !== (userInfo.phone || null) ||
      // email !== (userInfo.email || null) ||
      // position !== (userInfo.position || null) ||
      internalId !== (userInfo.internalId || null)
    );
  };

  const handleClickSubmitButton = async () => {
    setHasSubmitted(true);
    // if (!hasChanges()) {
    //   showToastFn("Don't have any information change!");
    //   return;
    // }

    // Check for date overlap errors first
    const hasDateOverlaps = Object.values(dateValidationErrors).some(
      (error) => error
    );
    if (hasDateOverlaps) {
      showToastFn('Overlapping date ranges in attendance exceptions.');
      return;
    }

    // Check for invalid date range errors (start date after end date)
    const hasInvalidDateRanges = Object.values(invalidDateRangeErrors).some(
      (error) => error
    );
    if (hasInvalidDateRanges) {
      showToastFn(
        'Start date cannot be after end date in attendance exceptions.'
      );
      return;
    }

    // Validate attendance exceptions
    const hasMainRowData = startDate && endDate && reason;
    const hasExtraRowData = extraAttendanceExceptions.some(
      (row) => row.startDate && row.endDate && row.reason
    );

    if (hasMainRowData || hasExtraRowData) {
      // Validate that all attendance exceptions have complete data
      if (hasMainRowData && (!startDate || !endDate || !reason.trim())) {
        showToastFn(
          'Please fill in all fields for the main attendance exception.'
        );
        return;
      }

      const incompleteExtraRows = extraAttendanceExceptions.filter(
        (row) =>
          (row.startDate && row.endDate && !row.reason.trim()) ||
          (row.startDate && row.reason.trim() && !row.endDate) ||
          (row.endDate && row.reason.trim() && !row.startDate)
      );

      if (incompleteExtraRows.length > 0) {
        showToastFn('Please fill in all fields for all attendance exceptions.');
        return;
      }
    }

    if (!validateFields()) {
      showToastFn('Please fill in all required fields.');
      return;
    }
    await requestUpdateUserInfo();
  };

  const showToastFn = debounce((message) => {
    toast.error(message);
  }, 100);

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClickCancel}
      size="xl"
      hideCloseButton={true}
      shouldBlockScroll={true}
      classNames={{
        base: 'max-h-[90vh] overflow-hidden',
        body: 'overflow-y-auto max-h-[calc(90vh-120px)] custom-scroll'
      }}
    >
      <ModalContent
        className="max-h-[90vh] outline-none focus:outline-none"
        onClick={handleContentClick}
      >
        <>
          <ModalHeader className="text-left text-2xl font-semibold">
            Update User Info
          </ModalHeader>
          <ModalBody className="py-0">
            {/* Date Hired & Annual Leave */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {/* or change to  md:grid-cols-2*/}
              {/* <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2"> */}
              <div className="grid gap-1">
                <Label htmlFor="fullName">Full Name </Label>
                <Input
                  id="fullName"
                  variant="bordered"
                  size="md"
                  classNames={{
                    ...stylesInput,
                    input: 'text-black dark:text-white'
                  }}
                  value={fullName}
                  isDisabled={true}
                  readOnly={true}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="koreanName">Korean Name </Label>
                <Input
                  id="koreanName"
                  variant="bordered"
                  size="md"
                  classNames={stylesInput}
                  value={koreanName}
                  onChange={(e) => setKoreanName(e.target.value)}
                  disabled={isUserRequest}
                  tabIndex={isUserRequest ? -1 : 0}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="khmerName">Khmer Name</Label>
                <Input
                  id="khmerName"
                  variant="bordered"
                  size="md"
                  classNames={stylesInput}
                  value={khmerName}
                  onChange={(e) => setKhmerName(e.target.value)}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="gender">Gender</Label>
                <Input
                  id="gender"
                  variant="bordered"
                  size="md"
                  classNames={stylesInput}
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="edu">Education</Label>
                <Input
                  id="edu"
                  variant="bordered"
                  size="md"
                  classNames={stylesInput}
                  value={edu}
                  onChange={(e) => setEdu(e.target.value)}
                />
              </div>

              <div className="grid gap-1">
                <Label htmlFor="topikLevel">TOPIK Level</Label>
                <Select
                  selectedKeys={new Set([topikLevel])}
                  onSelectionChange={handleTopikLevelChange}
                  className="w-full"
                  disallowEmptySelection
                  classNames={stylesSelectInput}
                  variant="bordered"
                  size="sm"
                  placeholder={
                    topikLevelOptions.find((t) => t.key === topikLevel)
                      ?.label || 'Select TOPIK Level'
                  }
                >
                  {topikLevelOptions.map((level) => (
                    <SelectItem key={level.key}>{level.label}</SelectItem>
                  ))}
                </Select>
              </div>
              <div className="grid gap-1">
                <Label htmlFor="dateOfBirth">Date of Birth</Label>
                <DatePicker
                  variant="bordered"
                  classNames={stylesDatePicker}
                  dateInputClassNames={stylesDateInput}
                  value={dateOfBirth as any}
                  onChange={(e) => setDateOfBirth(e)}
                  // isDisabled={isUserRequest}
                />
              </div>

              <div className="grid gap-1">
                <Label htmlFor="phone">Phone Number</Label>
                <Input
                  id="phone"
                  variant="bordered"
                  size="md"
                  classNames={{
                    ...stylesInput,
                    input: 'text-black dark:text-white'
                  }}
                  value={phone}
                  isDisabled={true}
                  readOnly={true}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  variant="bordered"
                  size="md"
                  classNames={{
                    ...stylesInput,
                    input: 'text-black dark:text-white'
                  }}
                  value={email}
                  isDisabled={true}
                  readOnly={true}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="grid gap-1">
                <Label htmlFor="position">Position</Label>
                <Input
                  id="position"
                  variant="bordered"
                  size="md"
                  classNames={{
                    ...stylesInput,
                    input: 'text-black dark:text-white'
                  }}
                  value={position}
                  isDisabled={true}
                  readOnly={true}
                  onChange={(e) => setPosition(e.target.value)}
                />
              </div>
              {/* </div> */}
              <div className="grid gap-1">
                <Label htmlFor="hiredDate">Date Hired</Label>
                <DatePicker
                  variant="bordered"
                  classNames={{
                    ...stylesDatePicker,
                    input: 'text-black'
                  }}
                  dateInputClassNames={stylesDateInput}
                  isDisabled={true}
                  value={selectedDate as any}
                  onChange={(e) => {
                    setSelectedDate(e);
                    setFormErrors((prev) => ({ ...prev, hiredDate: false }));
                  }}
                />
              </div>
              <div className="grid gap-1">
                <Label htmlFor="annualLeaveAvailable">
                  Annual Leave Available
                </Label>
                <Input
                  type="number"
                  id="annualLeaveAvailable"
                  variant="bordered"
                  size="md"
                  classNames={stylesInput}
                  value={annualLeaveAvailable}
                  onChange={(e) => setAnnualLeaveAvailable(e.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="grid gap-1">
                <Label htmlFor="role">Role</Label>
                <Select
                  selectedKeys={new Set([selectedRole])}
                  className="w-full"
                  onSelectionChange={handleSelectRoleChange}
                  onClick={(e) => e.stopPropagation()}
                  disableAnimation={true}
                  disallowEmptySelection={true}
                  popoverProps={{
                    classNames: {
                      content: 'p-2 rounded-lg shadow-lg border'
                    }
                  }}
                  classNames={stylesSelectInput}
                  variant="bordered"
                  size="sm"
                  showScrollIndicators={true}
                  placeholder={roleLabels[selectedRole] || selectedRole}
                >
                  {listAllRole.map((role: any) => (
                    <SelectItem
                      key={role.key}
                      className={`px-2 py-2 hover:bg-[#F2F0F9] ${
                        role.key === selectedRole
                          ? 'bg-[#F2F0F9] dark:bg-gray-800'
                          : ''
                      }`}
                    >
                      {role.label}
                    </SelectItem>
                  ))}
                </Select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="contract">Contract</Label>
                <Select
                  selectedKeys={selectedContractId ? [selectedContractId] : []}
                  className="w-full"
                  // onSelectionChange={handleSelectContractChange}
                  onSelectionChange={(keys) => {
                    handleSelectContractChange(keys);
                    setFormErrors((prev) => ({ ...prev, contract: false }));
                  }}
                  onClick={(e) => e.stopPropagation()}
                  disableAnimation={true}
                  popoverProps={{
                    classNames: {
                      content: 'p-2 rounded-lg shadow-lg border'
                    }
                  }}
                  classNames={stylesSelectInput}
                  variant="bordered"
                  size="sm"
                  showScrollIndicators={true}
                  placeholder={displayContractName}
                >
                  {(Array.isArray(allContract) ? allContract : []).map(
                    (contract: any) => (
                      <SelectItem
                        key={contract.id}
                        className={`px-2 py-2 hover:bg-[#F2F0F9] ${
                          contract.id === (selectedContractId || '')
                            ? 'bg-[#F2F0F9] dark:bg-gray-800'
                            : ''
                        }`}
                      >
                        {contract.name}
                      </SelectItem>
                    )
                  )}
                </Select>
              </div>
            </div>
            {/* Department */}
            <div className="relative grid gap-2">
              <Label htmlFor="department">Department</Label>
              <Select
                isDisabled={true}
                selectedKeys={
                  selectedDepartmentId ? [selectedDepartmentId] : []
                }
                className="w-full focus:outline-none focus:ring-0"
                onSelectionChange={handleSelectDepartmentChange}
                onClick={(e) => e.stopPropagation()}
                disableAnimation={true}
                popoverProps={{
                  classNames: {
                    content: 'p-2 rounded-lg shadow-lg border'
                  }
                }}
                classNames={{
                  ...stylesSelectInput,
                  selectorIcon: 'hidden'
                }}
                variant="bordered"
                size="sm"
                showScrollIndicators={true}
                placeholder={displayDepartmentName}
              >
                {departments.map((department: any) => (
                  <SelectItem
                    key={department.id}
                    className={`px-2 py-2 hover:bg-[#F2F0F9] ${
                      department.id === (selectedDepartmentId || '')
                        ? 'bg-[#F2F0F9] dark:bg-gray-800'
                        : ''
                    }`}
                  >
                    {department.name}
                  </SelectItem>
                ))}
              </Select>
            </div>

            {/* First & Second Manager */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* <div className="grid gap-2">
                <Label htmlFor="firstmanager">First Manager</Label>
                <Select
                  selectedKeys={
                    selectedFirstManagerId ? [selectedFirstManagerId] : []
                  }
                  className="w-full"
                  onSelectionChange={(keys) => {
                    handleSelectFirstManagerChange(keys);
                    setFormErrors((prev) => ({ ...prev, firstManager: false }));
                  }}
                  onClick={(e) => e.stopPropagation()}
                  disableAnimation={true}
                  disallowEmptySelection={true}
                  popoverProps={{
                    classNames: {
                      content: 'p-2 rounded-lg shadow-lg border'
                    }
                  }}
                  classNames={stylesSelectInput}
                  variant="bordered"
                  size="sm"
                  showScrollIndicators={true}
                  placeholder={displayFirstManagerName}
                  isDisabled={isCEO}
                >
                  {allManagers.map((manager: any) => (
                    <SelectItem
                      key={manager?.id}
                      className={`px-2 py-2 hover:bg-[#F2F0F9] ${
                        manager?.id === (selectedFirstManagerId || '')
                          ? 'bg-[#F2F0F9] dark:bg-gray-800'
                          : ''
                      }`}
                    >
                      {manager?.name}
                    </SelectItem>
                  ))}
                </Select>
              </div> */}

              {/* <div className="grid gap-2">
                <Label htmlFor="secondmanager">Second Manager</Label>
                <Select
                  selectedKeys={
                    selectedSecondManagerId ? [selectedSecondManagerId] : []
                  }
                  className="w-full"
                  onSelectionChange={handleSelectSecondManagerChange}
                  onClick={(e) => e.stopPropagation()}
                  disableAnimation={true}
                  popoverProps={{
                    classNames: {
                      content: 'p-2 rounded-lg shadow-lg border'
                    }
                  }}
                  classNames={stylesSelectInput}
                  variant="bordered"
                  size="sm"
                  showScrollIndicators={true}
                  placeholder={displaySecondManagerName}
                  isDisabled={isCEO}
                >
                  {allManagers.map((manager: any) => (
                    <SelectItem
                      key={manager?.id}
                      className={`px-2 py-2 hover:bg-[#F2F0F9] ${
                        manager?.id === (selectedSecondManagerId || '')
                          ? 'bg-[#F2F0F9] dark:bg-gray-800'
                          : ''
                      }`}
                    >
                      {manager?.name}
                    </SelectItem>
                  ))}
                </Select>
              </div> */}
              {/* Internal/Company ID */}
              <div className="relative grid gap-2">
                <Label htmlFor="internalId">Internal/Company ID</Label>
                <Input
                  id="internalId"
                  variant="bordered"
                  size="md"
                  placeholder="Enter Company ID"
                  classNames={stylesInput}
                  value={internalId}
                  onChange={(e) => setInternalId(e.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="workHour">Work Hour</Label>
                <div className="relative">
                  <Select
                    selectedKeys={new Set(workHour ? [workHour] : [])}
                    onSelectionChange={handleWorhHourChange}
                    className="w-full"
                    disallowEmptySelection={false}
                    classNames={{
                      ...stylesSelectInput,
                      listbox:
                        'max-h-[200px] overflow-y-auto [&_svg]:hidden scrollbar-hide'
                    }}
                    variant="bordered"
                    size="sm"
                    placeholder={
                      workHourOptions.find((w) => w.key === workHour)?.label ||
                      'Select Work Hour'
                    }
                  >
                    <>
                      {workHourOptions.map((option) => (
                        <SelectItem key={option.key}>{option.label}</SelectItem>
                      ))}
                      <SelectItem
                        key="add_custom"
                        className="sticky bottom-0 z-10 border-gray-200 bg-white text-blue-600 hover:text-blue-700 dark:border dark:bg-background"
                      >
                        + Add hour
                      </SelectItem>
                    </>
                  </Select>

                  {/* Custom hour overlay (shown when "+ Add hour" is clicked) */}
                  {showCustomHourInput && (
                    <div className="custom-hour-overlay absolute left-0 right-0 top-full z-50 mt-1 rounded-lg border border-gray-300 bg-white p-3 shadow-lg dark:border-gray-600 dark:bg-background">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="time-picker-start relative">
                          <div
                            className="flex w-[100px] cursor-pointer items-center justify-between rounded-[8px] border border-[#E4E4E7] px-[9px] py-1.5 dark:border-gray-600"
                            onClick={() =>
                              setShowStartTimePicker(!showStartTimePicker)
                            }
                          >
                            <img
                              src={getAssetPath('/svg/timeicon.svg')}
                              alt=""
                              className="h-4 w-4 dark:invert"
                            />
                            <span className="text-sm">
                              {customStartHour || 'Select'}
                            </span>
                          </div>
                          <TimePicker
                            value={customStartHour}
                            onChange={setCustomStartHour}
                            isOpen={showStartTimePicker}
                            onClose={() => setShowStartTimePicker(false)}
                          />
                        </div>
                        <span className="text-sm text-gray-500">to</span>
                        <div className="time-picker-end relative">
                          <div
                            className="flex w-[100px] cursor-pointer items-center justify-between rounded-[8px] border border-[#E4E4E7] px-[9px] py-1.5 dark:border-gray-600"
                            onClick={() =>
                              setShowEndTimePicker(!showEndTimePicker)
                            }
                          >
                            <img
                              src={getAssetPath('/svg/timeicon.svg')}
                              alt=""
                              className="h-4 w-4 dark:invert"
                            />
                            <span className="text-sm">
                              {customEndHour || 'Select'}
                            </span>
                          </div>
                          <TimePicker
                            value={customEndHour}
                            onChange={setCustomEndHour}
                            isOpen={showEndTimePicker}
                            onClose={() => setShowEndTimePicker(false)}
                          />
                        </div>
                      </div>
                      <div className="">
                        <Label className="mb-1 block text-xs">Work type</Label>
                        {isLoadingWorkTypes ? (
                          <Spinner size="sm" />
                        ) : (
                          <Select
                            items={workTypes}
                            placeholder="Select work type"
                            selectedKeys={
                              selectedWorkType ? [selectedWorkType] : []
                            }
                            onSelectionChange={(keys) => {
                              const value = Array.from(keys)[0] as string;
                              setSelectedWorkType(value);
                            }}
                            classNames={{
                              trigger:
                                'border border-gray-300 dark:border-gray-600 min-h-8 h-8 rounded-lg',
                              listbox:
                                'max-h-[200px] overflow-y-auto [&_svg]:hidden scrollbar-hide'
                            }}
                          >
                            {(workType: WorkType) => (
                              <SelectItem
                                key={workType.id.toString()}
                                textValue={formatWorkType(workType.workType)}
                              >
                                {formatWorkType(workType.workType)}
                              </SelectItem>
                            )}
                          </Select>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Role & Contract */}
            {/* Attendance Exception */}
            <div className="relative grid gap-2 pt-4">
              <div className="rounded-lg border border-gray-300 p-4">
                <div className="-mt-7 mb-4 ml-1 w-fit bg-white px-1 dark:bg-background">
                  <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                    Attendance Exception
                  </h2>
                </div>
                {/* Scrollable content area */}
                <ScrollArea
                  className={`${
                    extraAttendanceExceptions.length === 0
                      ? 'h-[50px]'
                      : extraAttendanceExceptions.length === 1
                      ? 'h-[100px]'
                      : 'h-[110px]'
                  } [&_[data-orientation="vertical"]]:!hidden`}
                >
                  <div className="mb-2 flex items-center gap-2">
                    <div className="grid gap-1">
                      <DatePicker
                        variant="bordered"
                        classNames={stylesDatePicker}
                        dateInputClassNames={stylesDateInput}
                        value={startDate as any}
                        onChange={(e) => updateMainRowDates('startDate', e)}
                      />
                    </div>
                    <div className="grid gap-1">
                      <DatePicker
                        variant="bordered"
                        classNames={stylesDatePicker}
                        dateInputClassNames={stylesDateInput}
                        value={endDate as any}
                        onChange={(e) => updateMainRowDates('endDate', e)}
                      />
                    </div>
                    <Input
                      id="reason"
                      type="text"
                      variant="bordered"
                      size="md"
                      placeholder="Enter reason"
                      classNames={stylesInput}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                    {/* First row: show Plus when no extra rows; otherwise show Subtract */}
                    {extraAttendanceExceptions.length === 0 ? (
                      <Button
                        isIconOnly
                        size="sm"
                        variant="bordered"
                        className="rounded-md border-gray-300 hover:bg-gray-50"
                        onPress={addExtraAttendanceException}
                      >
                        <PlusIcon className="h-4 w-4 text-gray-600" />
                      </Button>
                    ) : (
                      <Button
                        isIconOnly
                        size="sm"
                        variant="bordered"
                        className="rounded-md border-gray-300 hover:bg-gray-50"
                        onPress={() => removeExtraAttendanceException('main')}
                      >
                        -
                      </Button>
                    )}
                  </div>
                  {extraAttendanceExceptions.map((row, idx) => (
                    <div key={row.id} className="mb-2 flex items-center gap-2">
                      <div className="grid gap-1">
                        <DatePicker
                          variant="bordered"
                          classNames={stylesDatePicker}
                          dateInputClassNames={stylesDateInput}
                          value={row.startDate as any}
                          onChange={(e) =>
                            updateExtraAttendanceException(
                              row.id,
                              'startDate',
                              e
                            )
                          }
                        />
                      </div>
                      <div className="grid gap-1">
                        <DatePicker
                          variant="bordered"
                          classNames={stylesDatePicker}
                          dateInputClassNames={stylesDateInput}
                          value={row.endDate as any}
                          onChange={(e) =>
                            updateExtraAttendanceException(row.id, 'endDate', e)
                          }
                        />
                      </div>
                      <Input
                        id={`reason-${row.id}`}
                        type="text"
                        variant="bordered"
                        size="md"
                        placeholder="Enter reason"
                        classNames={stylesInput}
                        value={row.reason}
                        onChange={(e) =>
                          updateExtraAttendanceException(
                            row.id,
                            'reason',
                            e.target.value
                          )
                        }
                      />
                      {/* Subtract button only on non-last extra rows */}
                      {idx !== extraAttendanceExceptions.length - 1 && (
                        <Button
                          isIconOnly
                          size="sm"
                          variant="bordered"
                          className="rounded-md border-gray-300 hover:bg-gray-50"
                          onPress={() => removeExtraAttendanceException(row.id)}
                        >
                          -
                        </Button>
                      )}
                      {/* Plus only on the last extra row (so the button moves down as you add) */}
                      {idx === extraAttendanceExceptions.length - 1 && (
                        <Button
                          isIconOnly
                          size="sm"
                          variant="bordered"
                          className="rounded-md border-gray-300 hover:bg-gray-50"
                          onPress={addExtraAttendanceException}
                        >
                          <PlusIcon className="h-4 w-4 text-gray-600" />
                        </Button>
                      )}
                    </div>
                  ))}
                </ScrollArea>
              </div>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button
              color="default"
              variant="light"
              className="h-8 rounded-md border border-gray-300 px-4 py-2 hover:bg-gray-200"
              onPress={handleClickCancel}
            >
              Cancel
            </Button>
            <Button
              color="primary"
              className="hover:bg-blue-dark h-8 rounded-md bg-blue-500 px-4 py-2 text-white shadow focus:ring-primary"
              // isLoading={isLoading}
              onPress={handleClickSubmitButton}
            >
              {isLoading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                'Save'
              )}
            </Button>
          </ModalFooter>
        </>
      </ModalContent>
    </Modal>
  );
};

export default UpdateUserDialog;
