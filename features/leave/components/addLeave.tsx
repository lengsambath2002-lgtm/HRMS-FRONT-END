'use client';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import {
  addleave,
  getHolidays,
  leavesTypes,
  uploadFile
} from '@/features/leave/api/leave';
import 'react-datepicker/dist/react-datepicker.css';
import { Checkbox } from '@/components/ui/checkbox';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import React, { useEffect, useRef, useState } from 'react';
import { getApprover } from '@/features/requests/api/managerapproved';
import { ChevronDownIcon } from '@/components/tables/table/ChevronDownIcon';
import { DatePickerDemo } from '@/components/datecustom/datepickerdemo';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { showToast } from '@/features/leave/api/leaveManage';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { getSummary } from '@/features/summary/api/summary';
import { Spinner } from '@nextui-org/react';
import { MessageDialog } from '@/components/ui/message-dialog';
import { X } from 'lucide-react';
import { sendWebPushNotification } from '@/features/notifications/api/notification';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { DatePickerInput } from '@/components/datecustom/DatePickerInput';
import { getAssetPath } from '@/lib/utils';
import Image from 'next/image';
import { errorMessage as apiErrorMessage } from '@/features/employees/api/management';

/** Values of an earlier (cancelled or rejected) request, to send it again. */
export type LeavePrefill = {
  leaveTypeId?: string;
  startDate?: string;
  endDate?: string;
  startShift?: string;
  endShift?: string;
  reason?: string;
};

const AddLeave = ({
  isOpen,
  setIsOpen,
  setIsReload,
  prefill
}: {
  isOpen: boolean;
  setIsOpen: any;
  setIsReload: React.Dispatch<React.SetStateAction<boolean>>;
  prefill?: LeavePrefill | null;
}) => {
  const { t } = useI18n();
  const [approvedata, setData] = useState<any>([]);
  const [referancedata, setreference] = useState<any>('');
  const [loading, setLoading] = useState(false); // Track button loading state
  const [selectedStartDate, setSelectedStartDate] = useState<Date | undefined>(
    undefined
  );
  const [selectedEndDate, setselectedEndDate] = useState<Date | undefined>(
    undefined
  );
  const [approvedmanager, setapprovedmanager] = useState<any>([]);
  const [leaveType, setLeaveType] = useState<any[]>([]);
  const [leaveTypeVal, setleaveType] = useState('ANNUAL_LEAVE');
  const [selectedApprovers, setSelectedApprovers] = useState<string[]>([]);
  // no manager above this person: requests would be refused, so say so before they fill the form
  const [noApprover, setNoApprover] = useState(false);
  const [approverDropdownOpen, setApproverDropdownOpen] = useState(false);
  const [approverSearchTerm, setApproverSearchTerm] = useState('');
  const approverDropdownRef = useRef<HTMLDivElement>(null);
  const [isMorningStartShiftChecked, setIsMorningChecked] = useState(true);
  const [isAfternoonChecked, setIsAfternoonChecked] = useState(false);
  const [selectedStartShift, setselectedStartShift] = useState('MORNING');
  const [isMorningEndChecked, setMorningEndChecked] = useState(false);
  const [isAfternoonEndChecked, setAfternoonEndChecked] = useState(true);
  const [selectedEndShift, setselectedEndShift] = useState('EVENING');
  const [reasonValue, setReasonVal] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [duration, setDuration] = useState<number | string>(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [leaveBalances, setLeaveBalances] = useState<Record<string, number>>(
    {}
  );
  const [leaveBalanceData, setLeaveBalanceData] = useState<{
    [key: string]: { taken: number; available: number };
  }>({});
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadedFileId, setUploadedFileId] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Add validation state
  const [validationErrors, setValidationErrors] = useState<{
    startDate?: string;
    endDate?: string;
    reason?: string;
    approver?: string;
    attachment?: string;
  }>({});

  // Message dialog state
  const [messageDialogOpen, setMessageDialogOpen] = useState(false);
  const [messageDialogType, setMessageDialogType] = useState<
    'success' | 'error'
  >('success');
  const [messageDialogText, setMessageDialogText] = useState('');
  const [publicHolidays, setPublicHolidays] = useState<string[]>([]);
  const [isLoadingHolidays, setIsLoadingHolidays] = useState(false);

  useEffect(() => {
    const getSummaryData = async () => {
      try {
        const response = await getSummary(new Date().getFullYear());
        // console.log('response', response);
        const leaveBalances = response.data.payload.leaveBalances;

        const balanceData = {
          ANNUAL_LEAVE: {
            taken: leaveBalances?.annual_leave_taken ?? 0,
            available: leaveBalances?.annual_leave_available ?? 0
          },
          SICK_LEAVE: {
            taken: leaveBalances?.sick_leave_taken ?? 0,
            available: leaveBalances?.sick_leave_available ?? 0
          },
          SPECIAL_LEAVE: {
            taken: leaveBalances?.special_leave_taken ?? 0,
            available: leaveBalances?.special_leave_available ?? 0
          },
          MATERNITY_LEAVE: {
            taken: leaveBalances?.maternity_leave_taken ?? 0,
            available: leaveBalances?.maternity_leave_available ?? 0
          },
          WORK_RELATED_LEAVE: {
            taken: leaveBalances?.work_related_leave_taken ?? 0,
            available: leaveBalances?.work_related_leave_available ?? 0
          }
        };
        setLeaveBalanceData(balanceData);
      } catch (error) {
        console.error('Error fetching summary:', error);
      }
    };
    getSummaryData();
  }, []);

  useEffect(() => {
    const fetchManagerApprover = async () => {
      try {
        const response = await getApprover();
        const payload = response.data.payload;
        // Add null checks for the payload structure
        if (!payload) {
          showToast('No manager approver data available');
          return;
        }
        // Safely access referrerLoginId with null check
        const referrenceId = payload.referrerLoginId.loginId || '';
        // Safely map managers with null check
        const mappedManagers =
          payload?.managers?.map((manager: any) => ({
            managerId: manager.managerId,
            managerName: manager.managerName,
            loginId: manager.loginId,
            relationshipType: manager.relationshipType,
            fullName: '',
            position: '',
            department: ''
          })) || [];
        const newPayload = [...(mappedManagers || [])];
        setData(newPayload);
        setreference(referrenceId);
        const existingManagerIds = mappedManagers.map((m: any) => m.loginId);
        setSelectedApprovers(existingManagerIds);
        setNoApprover(existingManagerIds.length === 0);
      } catch (error) {
        showToast(`Error fetching manager approver: ${apiErrorMessage(error)}`);
        // console.error('Error fetching manager approver:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchManagerApprover();
  }, []);

  useEffect(() => {
    if (approvedata && approvedata.length > 0) {
      const loginIds = approvedata.map((data: any) => data.loginId);
      setapprovedmanager(loginIds);
    }
  }, [approvedata]);

  /* ----- List leave type ----- */
  useEffect(() => {
    const getLeaveType = async () => {
      try {
        const response = await leavesTypes();
        setLeaveType(response.data.payload);
      } catch (error) {
        console.error('Error fetching leave types:', error);
      }
    };
    getLeaveType();
  }, []);

  // Click anywhere to closed select Leave Type dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setDropdownOpen(false);
      }
      if (
        approverDropdownRef.current &&
        !approverDropdownRef.current.contains(event.target as Node)
      ) {
        setApproverDropdownOpen(false);
      }
    }

    if (dropdownOpen || approverDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    } else {
      document.removeEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [dropdownOpen, approverDropdownOpen]);

  /* ----- Start date -----*/
  const handleStartDateChange = (date: Date | undefined) => {
    setSelectedStartDate(date);
    // keep the end date on or after the new start date
    if (date && selectedEndDate && selectedEndDate < date)
      setselectedEndDate(date);
    // Clear validation error when user selects a date
    if (date && validationErrors.startDate) {
      setValidationErrors((prev) => ({ ...prev, startDate: undefined }));
    }
  };

  /* ----- End date -----*/
  const handleEndDateChange = (date: Date | undefined) => {
    setselectedEndDate(date);
    // Clear validation error when user selects a date
    if (date && validationErrors.endDate) {
      setValidationErrors((prev) => ({ ...prev, endDate: undefined }));
    }
  };

  // Format date function
  const formatDate = (date: Date | undefined): string => {
    if (!date) return '';

    const year = date.getFullYear();
    const month = date.getMonth() + 1; // Months are 0-based, so we add 1
    const day = date.getDate();

    return `${year}-${month < 10 ? '0' + month : month}-${
      day < 10 ? '0' + day : day
    }`;
  };

  const handleSelectionChange = (keys: any) => {
    const selectedKey = Array.from(keys)[0] as string; // if it's a single selection
    setleaveType(selectedKey);
    // Clear attachment validation error if switching to a leave type that doesn't require attachment
    if (
      selectedKey !== 'SICK_LEAVE' &&
      selectedKey !== 'SPECIAL_LEAVE' &&
      validationErrors.attachment
    ) {
      setValidationErrors((prev) => ({ ...prev, attachment: undefined }));
    }
  };

  const handleApproverSelection = (approverId: string) => {
    setSelectedApprovers((prev) => {
      const newSelection = prev.includes(approverId)
        ? prev.filter((id) => id !== approverId)
        : [...prev, approverId];

      // Clear validation error when approvers are selected
      if (newSelection.length > 0 && validationErrors.approver) {
        setValidationErrors((prevErrors) => ({
          ...prevErrors,
          approver: undefined
        }));
      }

      return newSelection;
    });

    // Update the referrer data when approver is selected
    if (referancedata) {
      // Keep the existing referrer data
      setreference(referancedata);
    }
  };

  const filteredApprovers = approvedata.filter((approver: any) =>
    approver.managerName
      .toLowerCase()
      .includes(approverSearchTerm.toLowerCase())
  );

  const closeModal = () => setIsOpen(false);

  // "Send again": start from the earlier request
  useEffect(() => {
    if (!isOpen || !prefill) return;
    const day = (iso?: string) => {
      if (!iso) return undefined;
      const [y, m, d] = iso.split('T')[0].split('-').map(Number);
      return y && m && d ? new Date(y, m - 1, d) : undefined;
    };
    if (prefill.leaveTypeId) setleaveType(prefill.leaveTypeId);
    setSelectedStartDate(day(prefill.startDate));
    setselectedEndDate(day(prefill.endDate));
    const ss = prefill.startShift === 'EVENING' ? 'EVENING' : 'MORNING';
    const es = prefill.endShift === 'MORNING' ? 'MORNING' : 'EVENING';
    setselectedStartShift(ss);
    setIsMorningChecked(ss === 'MORNING');
    setIsAfternoonChecked(ss === 'EVENING');
    setselectedEndShift(es);
    setMorningEndChecked(es === 'MORNING');
    setAfternoonEndChecked(es === 'EVENING');
    setReasonVal(prefill.reason ?? '');
  }, [isOpen, prefill]);

  const handleCheckboxStartShift = (shift: 'MORNING' | 'EVENING') => {
    setselectedStartShift(shift);
    setIsMorningChecked(shift === 'MORNING');
    setIsAfternoonChecked(shift === 'EVENING');
  };

  const handleCheckboxEndShift = (shift: 'MORNING' | 'EVENING') => {
    setselectedEndShift(shift);
    setMorningEndChecked(shift === 'MORNING');
    setAfternoonEndChecked(shift === 'EVENING');
  };

  const handleTextChange = (e: any) => {
    setReasonVal(e.target.value);
    // Clear validation error when user types
    if (e.target.value.trim() && validationErrors.reason) {
      setValidationErrors((prev) => ({ ...prev, reason: undefined }));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    setUploadedFileId(null);
    // Clear validation error when file is selected
    if (file && validationErrors.attachment) {
      setValidationErrors((prev) => ({ ...prev, attachment: undefined }));
    }
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setUploadedFileId(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleAddLeaveSubmit = async () => {
    // Validate form before submitting
    if (!validateForm()) {
      return; // Stop submission if validation fails
    }

    let fileId: string | null = null;
    if (
      selectedFile &&
      (leaveTypeVal === 'SICK_LEAVE' || leaveTypeVal === 'SPECIAL_LEAVE')
    ) {
      setIsUploading(true);
      try {
        const uploadResponse = await uploadFile(selectedFile);
        fileId = uploadResponse?.payload?.filename || null;
        if (fileId) {
          setUploadedFileId(fileId);
        }
      } catch (error: any) {
        const errorMessage =
          error?.response?.data?.message ||
          error?.data?.message ||
          error?.message ||
          'Failed to upload file';
        setMessageDialogType('error');
        setMessageDialogText(errorMessage);
        setMessageDialogOpen(true);
        setIsUploading(false);
        return; // Stop submission if file upload fails
      } finally {
        setIsUploading(false);
      }
    }
    // Prepare leave request body with file ID/name
    const requestLeaveBody = {
      leaveTypeId: leaveTypeVal,
      startDate: formatDate(selectedStartDate),
      endDate: formatDate(selectedEndDate),
      reason: reasonValue,
      startShift: selectedStartShift,
      endShift: selectedEndShift,
      approverLoginId: selectedApprovers,
      referrerLoginIds: referancedata,
      file: fileId || null // Send file ID/name or null if no file
    };

    let approverIds: Array<number> = [];
    approvedata.map((item: any) => {
      if (item.loginId == selectedApprovers) {
        console.log({ item });
        approverIds.push(item.managerId);
      }
    });
    setLoading(true);
    try {
      const response = await addleave(requestLeaveBody);
      closeModal();
      // Reset file state
      setSelectedFile(null);
      setUploadedFileId(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      setIsOpen(false);
      // setIsReload(true);
      setIsReload((prev) => !prev);
      toast.success(response?.message);

      // if (approverIds.length > 0) {
      //   await sendWebPushNotification({
      //     title: t('rf.requestLeave'),
      //     body: 'You have a new Request Leave',

      //     icon: '/logo/kosign.png',
      //     badge: '/logo/kosign.png',
      //     url: '/summary/leave',
      //     image: null,
      //     userIds: approverIds
      //   });
      // }
    } catch (error: any) {
      setIsReload(false);
      const errorMessage =
        error?.response?.data?.message ||
        error?.data?.message ||
        error?.message ||
        'Failed to submit leave request';
      setMessageDialogType('error');
      setMessageDialogText(errorMessage);
      setMessageDialogOpen(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!selectedStartDate || !selectedEndDate) {
      setPublicHolidays([]);
      setIsLoadingHolidays(false);
      return;
    }

    const fetchHolidays = async () => {
      setIsLoadingHolidays(true);
      try {
        const res = await getHolidays(
          format(selectedStartDate, 'yyyy-MM-dd'),
          format(selectedEndDate, 'yyyy-MM-dd')
        );

        // adjust if payload structure differs
        const holidays = res.data?.payload?.map((h: any) => h.date) || [];

        setPublicHolidays(holidays);
      } catch (error) {
        console.error('Failed to fetch holidays', error);
        setPublicHolidays([]);
      } finally {
        setIsLoadingHolidays(false);
      }
    };

    fetchHolidays();
  }, [selectedStartDate, selectedEndDate]);

  const isPublicHoliday = (date: Date) => {
    return publicHolidays.includes(format(date, 'yyyy-MM-dd'));
  };

  const isWorkingDay = (date: Date) => {
    const day = date.getDay();
    return day !== 0 && day !== 6 && !isPublicHoliday(date);
  };

  const calculateDuration = () => {
    if (!selectedStartDate || !selectedEndDate) return;

    const start = new Date(
      selectedStartDate.getFullYear(),
      selectedStartDate.getMonth(),
      selectedStartDate.getDate()
    );

    const end = new Date(
      selectedEndDate.getFullYear(),
      selectedEndDate.getMonth(),
      selectedEndDate.getDate()
    );

    if (end < start) {
      setDuration('Invalid date');
      return;
    }

    let total = 0;

    // Single-day leave
    if (start.getTime() === end.getTime()) {
      if (!isWorkingDay(start)) {
        setDuration(
          isPublicHoliday(start)
            ? t('rf.holidayNotAllowed')
            : t('rf.weekendNotAllowed')
        );
        return;
      }

      if (selectedStartShift === 'MORNING' && selectedEndShift === 'EVENING') {
        total = 1;
      } else if (selectedStartShift === selectedEndShift) {
        total = 0.5;
      } else {
        setDuration('Invalid date');
        return;
      }

      setDuration(total);
      return;
    }

    // ---------- MULTI DAY ----------
    let current = new Date(start);
    let workingDays = 0;

    while (current <= end) {
      if (isWorkingDay(current)) {
        workingDays++;
      }
      current.setDate(current.getDate() + 1);
    }

    if (workingDays === 0) {
      setDuration('Invalid date');
      return;
    }

    total = workingDays;

    // Start shift
    if (isWorkingDay(start) && selectedStartShift === 'EVENING') {
      total -= 0.5;
    }

    // End day shift
    if (isWorkingDay(end) && selectedEndShift === 'MORNING') {
      total -= 0.5;
    }

    setDuration(total);
  };

  useEffect(() => {
    if (isLoadingHolidays && selectedStartDate && selectedEndDate) {
      return; // Wait for holidays to load
    }
    calculateDuration();
  }, [
    selectedStartDate,
    selectedEndDate,
    selectedStartShift,
    selectedEndShift,
    publicHolidays,
    isLoadingHolidays
  ]);

  // Validation function
  const validateForm = () => {
    const errors: typeof validationErrors = {};

    // Check if start date is selected
    if (!selectedStartDate) {
      errors.startDate = t('rf.errStart');
    }

    // Check if end date is selected
    if (!selectedEndDate) {
      errors.endDate = t('rf.errEnd');
    }

    // Check if end date is after or equal to start date
    if (selectedStartDate && selectedEndDate) {
      const start = new Date(selectedStartDate);
      const end = new Date(selectedEndDate);
      start.setHours(0, 0, 0, 0);
      end.setHours(0, 0, 0, 0);

      if (end < start) {
        errors.endDate = 'End date must be after or equal to start date';
      }
    }

    // Check if reason is provided and not empty
    if (!reasonValue || reasonValue.trim().length === 0) {
      errors.reason = t('rf.errReason');
    }

    // Check if attachment is required (for SICK_LEAVE and SPECIAL_LEAVE)
    if (
      (leaveTypeVal === 'SICK_LEAVE' || leaveTypeVal === 'SPECIAL_LEAVE') &&
      !selectedFile &&
      !uploadedFileId
    ) {
      errors.attachment = t('rf.errAttachment');
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const closeMessageDialog = () => {
    setMessageDialogOpen(false);
  };

  return (
    <>
      {/* Main Leave Request Dialog */}
      <Dialog open={isOpen} onOpenChange={closeModal} modal={true}>
        <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto rounded-xl p-0 shadow-xl dark:bg-[#1c1c1e]/90 sm:w-full md:w-auto md:max-w-2xl">
          {/* Header */}
          {/* <DialogHeader className="relative w-full rounded-t-lg bg-[#F4F4F5] py-[16px] text-[16px] dark:bg-[#222222]">
            <div className="flex items-center justify-center">
              <DialogTitle className="text-center text-[16px]">
                {t('rf.requestLeave')}
              </DialogTitle>
            </div>
          </DialogHeader> */}
          <div className="flex items-center justify-start px-4 py-3">
            <DialogTitle className="text-center text-[18px]">
              {t('rf.requestLeave')}
            </DialogTitle>
          </div>

          {/* Body */}
          <div className="space-y-4 px-4">
            {/* Leave Type Section */}
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-0">
              <label className="min-w-[100px] text-sm font-medium text-black dark:text-white sm:pt-2 sm:font-normal">
                {t('rf.leaveType')}
              </label>
              <div className="flex w-full flex-wrap gap-x-4 gap-y-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Select
                    value={leaveTypeVal}
                    onValueChange={(value) => {
                      setleaveType(value);

                      if (value !== 'SICK_LEAVE' && value !== 'SPECIAL_LEAVE') {
                        setValidationErrors((prev) => ({
                          ...prev,
                          attachment: undefined
                        }));
                      }
                    }}
                  >
                    <SelectTrigger className="w-[170px] rounded-lg border border-gray-200 px-2 focus:ring-0">
                      <SelectValue placeholder={t('rf.selectLeaveType')} />
                    </SelectTrigger>

                    <SelectContent
                      position="popper"
                      side="bottom"
                      sideOffset={6}
                      avoidCollisions={false}
                      className="z-[9999] rounded-xl bg-white shadow-xl dark:border dark:bg-background dark:text-white"
                    >
                      {leaveType.map((type: any) => (
                        <SelectItem key={type.id} value={type.id}>
                          {type.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {/* show used and remain leave balance */}
                {leaveBalanceData[leaveTypeVal] && (
                  <div className="flex items-center space-x-2">
                    <span className="text-sm text-gray-500 dark:text-white">
                      Used: {leaveBalanceData[leaveTypeVal].taken || 0}
                    </span>
                    <span className="text-sm text-gray-500 dark:text-white">
                      Remaining: {leaveBalanceData[leaveTypeVal].available || 0}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Start Date Section */}
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-0">
              <label className="min-w-[100px] text-sm font-medium text-black dark:text-white sm:pt-2 sm:font-normal">
                {t('rf.startDate')} <span className="text-red-500">*</span>
              </label>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {/* <DatePickerDemo
                    value={selectedStartDate}
                    onValueChange={handleStartDateChange}
                    renderTrigger={(date) => (
                      <div
                        className={`flex w-[190px] cursor-pointer items-center justify-between rounded-[8px] border px-[10px] py-1.5 text-sm hover:bg-[#F4F4F5] ${validationErrors.startDate
                            ? 'border-red-500 bg-red-50'
                            : 'bg-white dark:bg-background'
                          }`}
                      >
                        <img
                          src="/svg/calendaricon2.svg"
                          alt="custom calendar"
                          className="h-4 w-4 dark:invert"
                        />
                        <span className="w-[120px] truncate text-sm text-gray-500 dark:text-white">
                          {date ? format(date, 'MMM d, yyyy') : t('rf.pickDate')}
                        </span>
                      </div>
                    )}
                  /> */}
                  <DatePickerInput
                    value={selectedStartDate}
                    onValueChange={handleStartDateChange}
                  />
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="start-morning"
                      checked={isMorningStartShiftChecked}
                      onCheckedChange={() =>
                        handleCheckboxStartShift('MORNING')
                      }
                      className="h-4 w-4 rounded-sm border-2 data-[state=checked]:border-primary"
                    />
                    <label
                      htmlFor="start-morning"
                      className="text-sm leading-none text-black peer-disabled:cursor-not-allowed peer-disabled:opacity-70 dark:text-white"
                    >
                      {t('rf.morning')}
                    </label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="start-afternoon"
                      checked={isAfternoonChecked}
                      onCheckedChange={() =>
                        handleCheckboxStartShift('EVENING')
                      }
                      className="h-4 w-4 rounded-sm border-2 data-[state=checked]:border-primary"
                    />
                    <label
                      htmlFor="start-afternoon"
                      className="text-sm leading-none text-black peer-disabled:cursor-not-allowed peer-disabled:opacity-70 dark:text-white"
                    >
                      {t('rf.afternoon')}
                    </label>
                  </div>
                </div>
                {validationErrors.startDate && (
                  <div className="mt-2">
                    <p className="text-sm text-red-500">
                      {validationErrors.startDate}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* End Date Section */}
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-0">
              <label className="min-w-[100px] text-sm font-medium text-black dark:text-white sm:pt-2 sm:font-normal">
                {t('rf.endDate')} <span className="text-red-500">*</span>
              </label>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  {/* <DatePickerDemo
                    value={selectedEndDate}
                    onValueChange={handleEndDateChange}
                    renderTrigger={(date) => (
                      <div
                        className={`flex w-[190px] cursor-pointer items-center justify-between rounded-[8px] border px-[10px] py-1.5 text-sm hover:bg-[#F4F4F5] ${validationErrors.endDate
                            ? 'border-red-500 bg-red-50'
                            : 'bg-white dark:bg-background'
                          }`}
                      >
                        <img
                          src="/svg/calendaricon2.svg"
                          alt="custom calendar"
                          className="h-4 w-4 dark:invert"
                        />
                        <span className="w-[120px] truncate text-sm text-gray-500 dark:text-white">
                          {date ? format(date, 'MMM d, yyyy') : t('rf.pickDate')}
                        </span>
                      </div>
                    )}
                  /> */}
                  <DatePickerInput
                    value={selectedEndDate}
                    onValueChange={handleEndDateChange}
                    minDate={selectedStartDate}
                  />
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="end-morning"
                      checked={isMorningEndChecked}
                      onCheckedChange={() => handleCheckboxEndShift('MORNING')}
                      className="h-4 w-4 rounded-sm border-2 data-[state=checked]:border-primary"
                    />
                    <label
                      htmlFor="end-morning"
                      className="text-sm leading-none text-black peer-disabled:cursor-not-allowed peer-disabled:opacity-70 dark:text-white"
                    >
                      {t('rf.morning')}
                    </label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="end-afternoon"
                      checked={isAfternoonEndChecked}
                      onCheckedChange={() => handleCheckboxEndShift('EVENING')}
                      className="h-4 w-4 rounded-sm border-2 data-[state=checked]:border-primary"
                    />
                    <label
                      htmlFor="end-afternoon"
                      className="text-sm leading-none text-black peer-disabled:cursor-not-allowed peer-disabled:opacity-70 dark:text-white"
                    >
                      {t('rf.afternoon')}
                    </label>
                  </div>
                </div>
                {validationErrors.endDate && (
                  <div className="mt-2">
                    <p className="text-sm text-red-500">
                      {validationErrors.endDate}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Duration Section */}
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-0">
              <label className="min-w-[100px] text-sm font-medium text-black dark:text-white sm:pt-2 sm:font-normal">
                {t('rf.duration')}
              </label>
              <div className="flex-1">
                <div className="flex max-w-[170px] cursor-default items-center justify-between rounded-lg border px-[10px] py-1.5 dark:bg-background">
                  <Image
                    src={getAssetPath('/svg/timeicon.svg')}
                    alt="svg"
                    width={16}
                    height={16}
                    className="dark:invert"
                  />
                  <span className="w-[120px] truncate text-sm text-gray-500 dark:text-white">
                    {isLoadingHolidays &&
                    selectedStartDate &&
                    selectedEndDate ? (
                      <span className="text-gray-400 dark:text-gray-500">
                        {t('rf.calculating')}
                      </span>
                    ) : typeof duration === 'string' ? (
                      <span className="text-black dark:text-white">
                        {duration}
                      </span>
                    ) : (
                      <>
                        {typeof duration === 'number' ? (
                          <>
                            {duration.toFixed(1)}{' '}
                            {duration < 1 || duration === 1 ? 'day' : 'days'}{' '}
                            off
                          </>
                        ) : (
                          <span className="text-black dark:text-white">
                            {duration}
                          </span>
                        )}
                      </>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Approver Section */}
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-0">
              <label className="min-w-[100px] text-sm font-medium text-black dark:text-white sm:pt-2 sm:font-normal">
                {t('rf.approver')}
              </label>
              <div className="flex-1">
                <div className="relative rounded-lg border dark:bg-background">
                  <div className="flex w-full items-center justify-between rounded-[8px] py-1.5 text-sm text-black dark:bg-background dark:text-black">
                    <div className="flex flex-1 flex-wrap items-center gap-1">
                      {selectedApprovers.length > 0 ? (
                        <>
                          {selectedApprovers.map((approverId, index) => {
                            const approver = approvedata.find(
                              (a: any) => a.loginId === approverId
                            );
                            return (
                              <div
                                key={approverId}
                                className="flex items-center gap-1 rounded-md px-2 py-1 text-xs dark:text-white"
                              >
                                <span>
                                  {index + 1}. {approver?.managerName}
                                </span>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                  }}
                                  className="ml-1 rounded-full p-0.5 hover:bg-gray-300"
                                ></button>
                              </div>
                            );
                          })}
                        </>
                      ) : (
                        <div className="flex items-center gap-3 px-3 text-black dark:text-white">
                          <span>No approver</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                {validationErrors.approver && (
                  <div className="mt-2">
                    <p className="text-sm text-red-500">
                      {validationErrors.approver}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Reason Section */}
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-0">
              <label className="min-w-[100px] text-sm font-medium text-black dark:text-white sm:pt-2 sm:font-normal">
                {t('rf.reason')} <span className="text-red-500">*</span>
              </label>
              <div className="mb-1 flex-1">
                <Textarea
                  placeholder={t('rf.reasonLeavePh')}
                  value={reasonValue}
                  onChange={handleTextChange}
                  className={`min-h-[80px] resize-y focus-visible:ring-0 focus-visible:ring-gray-200 dark:bg-background ${
                    validationErrors.reason ? 'border-red-500 bg-red-50' : ''
                  }`}
                  maxLength={180}
                  required
                />
                <div className="flex justify-between">
                  {validationErrors.reason && (
                    <p className="text-sm text-red-500">
                      {validationErrors.reason}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* File Upload Section - Only show for Sick Leave and Maternity Leave */}
            {(leaveTypeVal === 'SICK_LEAVE' ||
              leaveTypeVal === 'SPECIAL_LEAVE') && (
              <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-0">
                <label className="min-w-[100px] text-sm font-medium text-black dark:text-white sm:pt-2 sm:font-normal">
                  {t('rf.attachment')} <span className="text-red-500">*</span>
                </label>
                <div className="flex-1 space-y-2">
                  {!selectedFile && !uploadedFileId ? (
                    <div className="flex items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        onChange={handleFileChange}
                        className="hidden"
                        id="file-upload"
                        accept=".pdf,.xls,.xlsx,.doc,.docx,.jpg,.jpeg,.png"
                        disabled={isUploading}
                      />
                      <label
                        htmlFor="file-upload"
                        className={`flex w-full cursor-pointer items-center gap-2 rounded-[8px] border px-[10px] py-2 text-sm text-black dark:bg-[#222222] dark:text-white ${
                          validationErrors.attachment
                            ? 'border-red-500 bg-red-50'
                            : 'border-[#E4E4E7] dark:border'
                        }`}
                      >
                        <span>📎</span>
                        <span>Choose File</span>
                      </label>
                    </div>
                  ) : (
                    <label
                      htmlFor="file-upload"
                      className={`flex w-full cursor-pointer items-center gap-2 rounded-[8px] border px-[10px] py-2 text-sm text-black dark:bg-[#222222] dark:text-white ${
                        validationErrors.attachment
                          ? 'border-red-500 bg-red-50'
                          : 'border-[#E4E4E7] dark:border'
                      }`}
                    >
                      <span>📎</span>
                      <div className="flex items-center gap-2">
                        <span>
                          {selectedFile?.name ||
                            uploadedFileId ||
                            t('rf.noFile')}
                        </span>
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        onChange={handleFileChange}
                        className="hidden"
                        id="file-upload"
                        accept=".pdf,.xls,.xlsx,.doc,.docx,.jpg,.jpeg,.png"
                        disabled={isUploading}
                      />
                      <button
                        onClick={handleRemoveFile}
                        type="button"
                        disabled={isUploading || loading}
                        className="rounded-full p-1 hover:bg-gray-200 disabled:opacity-50 dark:hover:bg-gray-700"
                      >
                        <X size={18} />
                      </button>
                    </label>
                  )}
                  {validationErrors.attachment && (
                    <p className="text-sm text-red-500">
                      {validationErrors.attachment}
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {noApprover && (
            <div className="mx-4 mb-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              {t('rf.noApproverLeave')}
            </div>
          )}
          {/* Footer */}
          <div className="sticky bottom-0 z-10 flex items-center justify-end gap-2 px-4 py-4 backdrop-blur-md dark:bg-background">
            <Button
              type="button"
              variant="outline"
              onClick={closeModal}
              className="h-8 rounded-lg"
            >
              {t('rf.cancel')}
            </Button>
            <Button
              onClick={handleAddLeaveSubmit}
              disabled={loading || noApprover}
              className="
                h-8
                rounded-lg
                bg-[#596AF4]
                px-4
                text-white
                hover:bg-[#4956d4]
                disabled:opacity-50
                dark:text-white
              "
            >
              {loading ? (
                <div
                  className="h-5 w-5 animate-spin rounded-full border-b-2 border-blue-600"
                  aria-hidden
                />
              ) : (
                t('rf.applyLeave')
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Message Dialog for Success/Error */}
      <MessageDialog
        isOpen={messageDialogOpen}
        onClose={closeMessageDialog}
        type={messageDialogType}
        message={messageDialogText}
      />
    </>
  );
};

export default AddLeave;
