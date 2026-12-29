'use client';
import { parseDate } from '@internationalized/date';
import {
  updateUserInformation,
  createHours,
  getAllWorkHours,
  getAllWorkTypes,
  AssignRole
} from '@/features/employees/api/userManage';
import {
  DatePicker,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  Input,
  ModalHeader,
  Select,
  SelectItem
} from '@nextui-org/react';
import { DateValue } from '@react-types/datepicker';
import { useState } from 'react';
import * as React from 'react';
import { Selection } from '@react-types/shared';
import debounce from 'lodash.debounce';
import toast from 'react-hot-toast';
import { Add, Trash } from 'iconsax-react';
import TimePicker, { TimePickerTrigger } from '@/components/ui/time-picker';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { FormField } from '@/components/ui/form-field';
import { useI18n } from '@/lib/i18n/LanguageProvider';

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
  const { t } = useI18n();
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
      ''
  );

  // Handle the change in the selected department
  const handleSelectDepartmentChange = (keys: Selection) => {
    let selectedId: string | number | undefined;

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
      : ''
  );

  // Handle the change in the selected department
  const handleSelectFirstManagerChange = (keys: Selection) => {
    let selectedManagerId: string | number | undefined;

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
      : ''
  );

  // Handle the change in the selected department
  const handleSelectSecondManagerChange = (keys: Selection) => {
    let selectedManagerId: string | number | undefined;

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
    HR_ADMIN: t('empxEdit.roleHr'),
    MANAGER_ADMIN: t('empxEdit.roleManager'),
    USER: t('empxEdit.roleUser')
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
      ''
  );

  // Handle the change in the selected contract
  const handleSelectContractChange = (keys: Selection) => {
    let selectedId: string | number | undefined;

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
    ...[1, 2, 3, 4, 5, 6].map((n) => ({
      key: `LEVEL_${n}`,
      label: t('empxEdit.topikN', { n })
    })),
    { key: 'NONE', label: t('empxEdit.topikNone') }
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
      toast.error(t('empxEdit.loadWorkTypesFailed'));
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
    setFullName(userInfo?.fullName || null);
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
    setPhone(userInfo?.phone || null);
    setEmail(userInfo?.email || null);
    setInternalId(userInfo?.internalId || null);
    setWorkHour(
      userInfo?.default_work_hour
        ? `${userInfo.default_work_hour.startWorkTime}-${userInfo.default_work_hour.endWorkTime}`
        : ''
    );
    setPosition(userInfo?.position || null);
    // Reset the display name as well to match the default ID
    const defaultDept = departments.find(
      (dept) => dept.id === userInfo.department?.id
    );
    setDisplayDepartmentName(defaultDept?.name || '');

    const defaultContract = allContract.find(
      (cnt) => cnt.id === userInfo?.contract?.id
    );
    setDisplayContractName(defaultContract?.name || '');

    // Map the role to its label
    setDisplayRole(roleLabels[userInfo.roles[0]] || '');

    const defaultFirstManager = allManagers.find(
      (mng) => mng.id === managers[0]?.id
    );
    setDisplayFirstManagerName(defaultFirstManager?.name || '');

    const defaultSecondManager = allManagers.find(
      (mng) => mng.id === managers[1]?.id
    );
    setDisplaySecondManagerName(defaultSecondManager?.name || '');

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
    fullName: fullName ?? undefined,
    email: email ?? undefined,
    phone: phone ?? undefined,
    position: position ?? undefined,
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
            toast.error(t('empxEdit.newHourIdFailed'));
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
        toast.error(t('empxEdit.workTypeRequired'));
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

      toast.success(t('empxEdit.updated'));
      onSuccess();
      onClose();
      return response;
    } catch (e: any) {
      toast.error(
        t('empxEdit.updateFailed', {
          msg:
            e.response?.data?.message || e.message || t('empxEdit.unknownError')
        })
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
      fullName !== (userInfo.fullName || null) ||
      koreanName !== (userInfo.koreanName || null) ||
      khmerName !== (userInfo.khmerName || null) ||
      gender !== (userInfo.gender || null) ||
      edu !== (userInfo.edu || null) ||
      topikLevel !== (userInfo.topikLevel || null) ||
      phone !== (userInfo.phone || null) ||
      email !== (userInfo.email || null) ||
      position !== (userInfo.position || null) ||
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
      showToastFn(t('empxEdit.overlapToast'));
      return;
    }

    // Check for invalid date range errors (start date after end date)
    const hasInvalidDateRanges = Object.values(invalidDateRangeErrors).some(
      (error) => error
    );
    if (hasInvalidDateRanges) {
      showToastFn(t('empxEdit.rangeToast'));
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
        showToastFn(t('empxEdit.mainIncomplete'));
        return;
      }

      const incompleteExtraRows = extraAttendanceExceptions.filter(
        (row) =>
          (row.startDate && row.endDate && !row.reason.trim()) ||
          (row.startDate && row.reason.trim() && !row.endDate) ||
          (row.endDate && row.reason.trim() && !row.startDate)
      );

      if (incompleteExtraRows.length > 0) {
        showToastFn(t('empxEdit.rowsIncomplete'));
        return;
      }
    }

    if (!validateFields()) {
      showToastFn(t('empxEdit.requiredMissing'));
      return;
    }
    await requestUpdateUserInfo();
  };

  const showToastFn = debounce((message) => {
    toast.error(message);
  }, 100);

  // Shared NextUI field props: bordered, label above the field (§3 rule 3).
  const field = {
    variant: 'bordered' as const,
    labelPlacement: 'outside' as const
  };

  // One attendance-exception row (the first row is kept in its own state, as before).
  const exceptionRows = [
    {
      key: 'main',
      startDate,
      endDate,
      reason: reason || '',
      onStart: (v: DateValue | null) => updateMainRowDates('startDate', v),
      onEnd: (v: DateValue | null) => updateMainRowDates('endDate', v),
      onReason: (v: string) => setReason(v),
      canRemove: extraAttendanceExceptions.length > 0
    },
    ...extraAttendanceExceptions.map((row) => ({
      key: row.id,
      startDate: row.startDate,
      endDate: row.endDate,
      reason: row.reason,
      onStart: (v: DateValue | null) =>
        updateExtraAttendanceException(row.id, 'startDate', v),
      onEnd: (v: DateValue | null) =>
        updateExtraAttendanceException(row.id, 'endDate', v),
      onReason: (v: string) =>
        updateExtraAttendanceException(row.id, 'reason', v),
      canRemove: true
    }))
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClickCancel}
      size="2xl"
      placement="auto"
      scrollBehavior="inside"
      shouldBlockScroll={true}
    >
      <ModalContent onClick={handleContentClick}>
        <>
          <ModalHeader className="pr-12 text-lg font-semibold text-foreground">
            {t('empxEdit.title')}
          </ModalHeader>
          <ModalBody className="space-y-5 px-4 py-4 sm:px-6 sm:py-5">
            {/* Personal details */}
            <fieldset className="space-y-4">
              <legend className="mb-3 text-sm font-semibold text-foreground">
                {t('empxEdit.sectionPersonal')}
              </legend>
              <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
                <Input
                  {...field}
                  id="fullName"
                  label={t('empxEdit.fullName')}
                  placeholder=" "
                  value={fullName || ''}
                  onChange={(e) => setFullName(e.target.value)}
                />
                <Input
                  {...field}
                  id="koreanName"
                  label={t('empxEdit.koreanName')}
                  placeholder=" "
                  value={koreanName || ''}
                  onChange={(e) => setKoreanName(e.target.value)}
                  isDisabled={isUserRequest}
                />
                <Input
                  {...field}
                  id="khmerName"
                  label={t('empxEdit.khmerName')}
                  placeholder=" "
                  value={khmerName || ''}
                  onChange={(e) => setKhmerName(e.target.value)}
                />
                <Input
                  {...field}
                  id="gender"
                  label={t('empxEdit.gender')}
                  placeholder=" "
                  value={gender || ''}
                  onChange={(e) => setGender(e.target.value)}
                />
                <Input
                  {...field}
                  id="edu"
                  label={t('empxEdit.education')}
                  placeholder=" "
                  value={edu || ''}
                  onChange={(e) => setEdu(e.target.value)}
                />
                <Select
                  {...field}
                  label={t('empxEdit.topikLevel')}
                  selectedKeys={new Set([topikLevel])}
                  onSelectionChange={handleTopikLevelChange}
                  disallowEmptySelection
                  placeholder={
                    topikLevelOptions.find((o) => o.key === topikLevel)
                      ?.label || t('empxEdit.topikSelect')
                  }
                >
                  {topikLevelOptions.map((level) => (
                    <SelectItem key={level.key}>{level.label}</SelectItem>
                  ))}
                </Select>
                <DatePicker
                  {...field}
                  label={t('empxEdit.dateOfBirth')}
                  value={dateOfBirth as any}
                  onChange={(e) => setDateOfBirth(e)}
                />
                <Input
                  {...field}
                  id="phone"
                  type="tel"
                  label={t('empxEdit.phone')}
                  placeholder=" "
                  value={phone || ''}
                  onChange={(e) => setPhone(e.target.value)}
                />
                <Input
                  {...field}
                  id="email"
                  type="email"
                  label={t('empxEdit.email')}
                  placeholder=" "
                  value={email || ''}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </fieldset>

            {/* Job and work */}
            <fieldset className="space-y-4 border-t border-border pt-5">
              <legend className="sr-only">{t('empxEdit.sectionJob')}</legend>
              <h3 aria-hidden className="text-sm font-semibold text-foreground">
                {t('empxEdit.sectionJob')}
              </h3>
              <div className="grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2">
                <Input
                  {...field}
                  id="position"
                  label={t('empxEdit.position')}
                  placeholder=" "
                  value={position || ''}
                  onChange={(e) => setPosition(e.target.value)}
                />
                <Input
                  {...field}
                  id="internalId"
                  label={t('empxEdit.internalId')}
                  placeholder={t('empxEdit.internalIdPlaceholder')}
                  value={internalId || ''}
                  onChange={(e) => setInternalId(e.target.value)}
                />
                <DatePicker
                  {...field}
                  label={t('empxEdit.hiredDate')}
                  isDisabled={true}
                  value={selectedDate as any}
                  onChange={(e) => {
                    setSelectedDate(e);
                    setFormErrors((prev) => ({ ...prev, hiredDate: false }));
                  }}
                />
                <Input
                  {...field}
                  type="number"
                  id="annualLeaveAvailable"
                  label={t('empxEdit.annualLeave')}
                  placeholder=" "
                  classNames={{ input: 'tabular-nums' }}
                  value={annualLeaveAvailable ?? ''}
                  onChange={(e) => setAnnualLeaveAvailable(e.target.value)}
                />
                <Select
                  {...field}
                  label={t('empxEdit.role')}
                  selectedKeys={new Set([selectedRole])}
                  onSelectionChange={handleSelectRoleChange}
                  onClick={(e) => e.stopPropagation()}
                  disableAnimation={true}
                  disallowEmptySelection={true}
                  showScrollIndicators={true}
                  placeholder={
                    roleLabels[selectedRole] ||
                    selectedRole ||
                    t('empxEdit.selectRole')
                  }
                >
                  {listAllRole.map((role: any) => (
                    <SelectItem key={role.key}>{role.label}</SelectItem>
                  ))}
                </Select>
                <Select
                  {...field}
                  label={t('empxEdit.contract')}
                  selectedKeys={selectedContractId ? [selectedContractId] : []}
                  onSelectionChange={(keys) => {
                    handleSelectContractChange(keys);
                    setFormErrors((prev) => ({ ...prev, contract: false }));
                  }}
                  onClick={(e) => e.stopPropagation()}
                  disableAnimation={true}
                  showScrollIndicators={true}
                  placeholder={
                    displayContractName || t('empxEdit.selectContract')
                  }
                >
                  {(Array.isArray(allContract) ? allContract : []).map(
                    (contract: any) => (
                      <SelectItem key={contract.id}>{contract.name}</SelectItem>
                    )
                  )}
                </Select>
                <Select
                  {...field}
                  label={t('empxEdit.department')}
                  isDisabled={true}
                  selectedKeys={
                    selectedDepartmentId ? [selectedDepartmentId] : []
                  }
                  onSelectionChange={handleSelectDepartmentChange}
                  onClick={(e) => e.stopPropagation()}
                  disableAnimation={true}
                  showScrollIndicators={true}
                  placeholder={
                    displayDepartmentName || t('empxEdit.selectDepartment')
                  }
                >
                  {departments.map((department: any) => (
                    <SelectItem key={department.id}>
                      {department.name}
                    </SelectItem>
                  ))}
                </Select>

                {/* Work hours, with "+ Add work hours" opening the custom panel */}
                <div className="relative">
                  <Select
                    {...field}
                    label={t('empxEdit.workHour')}
                    selectedKeys={new Set(workHour ? [workHour] : [])}
                    onSelectionChange={handleWorhHourChange}
                    disallowEmptySelection={false}
                    classNames={{ listbox: 'max-h-[200px] overflow-y-auto' }}
                    placeholder={
                      workHourOptions.find((w) => w.key === workHour)?.label ||
                      t('empxEdit.selectWorkHour')
                    }
                  >
                    <>
                      {workHourOptions.map((option) => (
                        <SelectItem key={option.key} className="tabular-nums">
                          {option.label}
                        </SelectItem>
                      ))}
                      <SelectItem
                        key="add_custom"
                        textValue={t('empxEdit.addHour')}
                        className="font-medium text-primary-text"
                      >
                        {t('empxEdit.addHour')}
                      </SelectItem>
                    </>
                  </Select>

                  {showCustomHourInput && (
                    <div
                      role="group"
                      aria-label={t('empxEdit.newHour')}
                      className="custom-hour-overlay absolute inset-x-0 top-full z-dropdown mt-1 space-y-3 rounded-2xl border border-border bg-background p-3 shadow-lg"
                    >
                      <p className="text-sm font-semibold text-foreground">
                        {t('empxEdit.newHour')}
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="time-picker-start relative">
                          <FormField label={t('empxEdit.start')}>
                            <TimePickerTrigger
                              value={customStartHour}
                              open={showStartTimePicker}
                              onClick={() =>
                                setShowStartTimePicker(!showStartTimePicker)
                              }
                            />
                          </FormField>
                          <TimePicker
                            value={customStartHour}
                            onChange={setCustomStartHour}
                            isOpen={showStartTimePicker}
                            onClose={() => setShowStartTimePicker(false)}
                            placement="bottom"
                          />
                        </div>
                        <div className="time-picker-end relative">
                          <FormField label={t('empxEdit.end')}>
                            <TimePickerTrigger
                              value={customEndHour}
                              open={showEndTimePicker}
                              onClick={() =>
                                setShowEndTimePicker(!showEndTimePicker)
                              }
                            />
                          </FormField>
                          <TimePicker
                            value={customEndHour}
                            onChange={setCustomEndHour}
                            isOpen={showEndTimePicker}
                            onClose={() => setShowEndTimePicker(false)}
                            placement="bottom"
                          />
                        </div>
                      </div>
                      {isLoadingWorkTypes ? (
                        <Skeleton className="h-10 w-full rounded-lg" />
                      ) : (
                        <Select
                          {...field}
                          label={t('empxEdit.workType')}
                          items={workTypes}
                          placeholder={t('empxEdit.selectWorkType')}
                          selectedKeys={
                            selectedWorkType ? [selectedWorkType] : []
                          }
                          onSelectionChange={(keys) => {
                            const value = Array.from(keys)[0] as string;
                            setSelectedWorkType(value);
                          }}
                          classNames={{
                            listbox: 'max-h-[200px] overflow-y-auto'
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
                  )}
                </div>
              </div>
            </fieldset>

            {/* Attendance exceptions: a list that grows, one card per row */}
            <fieldset className="space-y-3 border-t border-border pt-5">
              <legend className="sr-only">{t('empxEdit.exceptions')}</legend>
              <h3 aria-hidden className="text-sm font-semibold text-foreground">
                {t('empxEdit.exceptions')}
              </h3>
              <ul className="space-y-3">
                {exceptionRows.map((row, idx) => {
                  const n = idx + 1;
                  const overlap = !!dateValidationErrors[row.key];
                  const badRange = !!invalidDateRangeErrors[row.key];
                  return (
                    <li
                      key={row.key}
                      className="rounded-2xl border border-border p-3"
                    >
                      <div className="mb-2 flex min-h-10 items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted-foreground">
                          {t('empxEdit.exRow', { n })}
                        </span>
                        {row.canRemove && (
                          <IconButton
                            label={t('empxEdit.removeException', { n })}
                            variant="danger"
                            icon={<Trash size={18} color="currentColor" />}
                            onClick={() =>
                              removeExtraAttendanceException(row.key)
                            }
                          />
                        )}
                      </div>
                      <div className="grid grid-cols-1 gap-x-3 gap-y-4 sm:grid-cols-2">
                        <DatePicker
                          {...field}
                          label={t('empxEdit.exStart')}
                          value={row.startDate as any}
                          onChange={(e) => row.onStart(e)}
                          isInvalid={overlap || badRange}
                        />
                        <DatePicker
                          {...field}
                          label={t('empxEdit.exEnd')}
                          value={row.endDate as any}
                          onChange={(e) => row.onEnd(e)}
                          isInvalid={overlap || badRange}
                          errorMessage={
                            badRange
                              ? t('empxEdit.rangeInline')
                              : overlap
                              ? t('empxEdit.overlapInline')
                              : undefined
                          }
                        />
                        <Input
                          {...field}
                          id={
                            row.key === 'main' ? 'reason' : `reason-${row.key}`
                          }
                          type="text"
                          label={t('empxEdit.exReason')}
                          placeholder={t('empxEdit.exReasonPlaceholder')}
                          className="sm:col-span-2"
                          value={row.reason}
                          onChange={(e) => row.onReason(e.target.value)}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <Button
                type="button"
                variant="secondary"
                className="w-full sm:w-auto"
                onClick={addExtraAttendanceException}
              >
                <Add size={18} color="currentColor" aria-hidden />
                {t('empxEdit.addException')}
              </Button>
            </fieldset>
          </ModalBody>
          <ModalFooter className="flex-col-reverse gap-2 border-t border-border px-4 py-3 sm:flex-row sm:justify-end sm:px-6">
            <Button
              type="button"
              variant="secondary"
              className="w-full sm:w-auto"
              onClick={handleClickCancel}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant="primary"
              className="w-full sm:w-auto"
              loading={isLoading}
              onClick={handleClickSubmitButton}
            >
              {t('common.save')}
            </Button>
          </ModalFooter>
        </>
      </ModalContent>
    </Modal>
  );
};

export default UpdateUserDialog;
