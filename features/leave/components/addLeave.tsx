'use client';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { getHolidays, uploadFile } from '@/features/leave/api/leave';
import {
  getActiveForms,
  optionLabel,
  optionValue
} from '@/features/requests/api/forms';
import { sendRequest } from '@/features/requests/api/requests';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Card } from '@/components/ui/card';
import { Banner } from '@/components/ui/banner';
import { FormField, Fieldset } from '@/components/ui/form-field';
import React, { useEffect, useRef, useState } from 'react';
import { getApprover } from '@/features/requests/api/managerapproved';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { showToast } from '@/features/leave/api/leaveManage';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import { getSummary } from '@/features/summary/api/summary';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { Clock, CloseCircle, DocumentUpload, TickCircle } from 'iconsax-react';
import { cn } from '@/lib/utils';
import ApproverList from '@/features/requests/components/ApproverList';
import RequestFooter from '@/features/requests/components/RequestFooter';
import RequestDatePicker from '@/features/requests/components/RequestDatePicker';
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
  // people in copy (required for leave): HR's referrer by default, or any of my approvers
  const [referrerOptions, setReferrerOptions] = useState<
    { loginId: string; name: string }[]
  >([]);
  const [selectedReferrers, setSelectedReferrers] = useState<string[]>([]);
  const [loading, setLoading] = useState(false); // Track button loading state
  const [selectedStartDate, setSelectedStartDate] = useState<Date | undefined>(
    undefined
  );
  const [selectedEndDate, setselectedEndDate] = useState<Date | undefined>(
    undefined
  );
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
    referrer?: string;
  }>({});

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
          showToast(t('rf.noApproverData'));
          return;
        }
        // HR's referrer for this person (the one Spring put in copy), offered first and chosen by default
        const ref = payload?.referrerLoginId;
        const referrenceId: string = ref?.loginId || '';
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
        const options: { loginId: string; name: string }[] = [];
        if (referrenceId)
          options.push({
            loginId: referrenceId,
            name: ref?.fullName || ref?.name || referrenceId
          });
        mappedManagers.forEach((m: any) => {
          if (m.loginId && !options.some((o) => o.loginId === m.loginId))
            options.push({
              loginId: m.loginId,
              name: m.managerName || m.loginId
            });
        });
        setReferrerOptions(options);
        setSelectedReferrers(referrenceId ? [referrenceId] : []);
        const existingManagerIds = mappedManagers.map((m: any) => m.loginId);
        setSelectedApprovers(existingManagerIds);
        setNoApprover(existingManagerIds.length === 0);
      } catch (error) {
        showToast(t('rf.approverLoadFailed', { msg: apiErrorMessage(error) }));
        // console.error('Error fetching manager approver:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchManagerApprover();
  }, []);

  /* ----- Leave types: the choices of the company's Leave form ----- */
  useEffect(() => {
    getActiveForms()
      .then((response) => {
        const form = (response.data.payload ?? []).find(
          (f) => f.kind === 'LEAVE'
        );
        const field = form?.fields.find((f) => f.key === 'leaveTypeId');
        setLeaveType(
          (field?.options ?? []).map((o) => ({
            id: optionValue(o),
            name: optionLabel(o)
          }))
        );
      })
      .catch((error) => console.error('Error fetching leave types:', error));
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
  };

  const toggleReferrer = (loginId: string) => {
    setSelectedReferrers((prev) => {
      const next = prev.includes(loginId)
        ? prev.filter((x) => x !== loginId)
        : [...prev, loginId];
      if (next.length && validationErrors.referrer)
        setValidationErrors((e) => ({ ...e, referrer: undefined }));
      return next;
    });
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
          t('rf.uploadFailed');
        toast.error(errorMessage);
        setIsUploading(false);
        return; // Stop submission if file upload fails
      } finally {
        setIsUploading(false);
      }
    }
    // The Leave form's values (POST /v1/requests docId "leave"); shifts as WorkShift 0 / 1
    const requestLeaveBody = {
      leaveTypeId: leaveTypeVal,
      startDate: formatDate(selectedStartDate),
      endDate: formatDate(selectedEndDate),
      reason: reasonValue,
      startShift: selectedStartShift === 'EVENING' ? 1 : 0,
      endShift: selectedEndShift === 'MORNING' ? 0 : 1,
      approverLoginId: selectedApprovers,
      referrerLoginIds: selectedReferrers.join(','),
      file: fileId || null // Send file ID/name or null if no file
    };

    setLoading(true);
    try {
      await sendRequest('leave', requestLeaveBody);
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
      toast.success(t('req.leaveSent'));
    } catch (error: any) {
      setIsReload(false);
      const errorMessage =
        error?.response?.data?.message ||
        error?.data?.message ||
        error?.message ||
        t('rf.leaveFailed');
      toast.error(errorMessage);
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
      setDuration(t('rf.invalidDate'));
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
        setDuration(t('rf.invalidDate'));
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
      setDuration(t('rf.invalidDate'));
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
        errors.endDate = t('rf.errEndAfterStart');
      }
    }

    // Check if reason is provided and not empty
    if (!reasonValue || reasonValue.trim().length === 0) {
      errors.reason = t('rf.errReason');
    }

    // Someone must be in copy (the server refuses a leave request without a referrer)
    if (!selectedReferrers.length) {
      errors.referrer = t('req.referrerRequired');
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

  const isFileType =
    leaveTypeVal === 'SICK_LEAVE' || leaveTypeVal === 'SPECIAL_LEAVE';
  const balance = leaveBalanceData[leaveTypeVal];

  // duration text: a number of days, or a message ("Weekend not allowed", "Check the dates")
  const durationText =
    isLoadingHolidays && selectedStartDate && selectedEndDate
      ? t('rf.calculating')
      : typeof duration === 'number'
      ? t(duration <= 1 ? 'rf.dayOffOne' : 'rf.daysOff', {
          n: duration.toFixed(1)
        })
      : duration;

  return (
    <Dialog open={isOpen} onOpenChange={closeModal} modal={true}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{t('rf.requestLeave')}</DialogTitle>
        </DialogHeader>

        <DialogBody className="space-y-4 py-4">
          {noApprover && (
            <Banner tone="warning">{t('rf.noApproverLeave')}</Banner>
          )}

          {/* Leave type + balance */}
          <div>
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
              <FormField label={t('rf.leaveType')}>
                <SelectTrigger className="min-w-[170px]">
                  <SelectValue placeholder={t('rf.selectLeaveType')} />
                </SelectTrigger>
              </FormField>
              <SelectContent position="popper" side="bottom" sideOffset={6}>
                {leaveType.map((type: any) => (
                  <SelectItem key={type.id} value={type.id}>
                    {type.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {balance && (
              // the balance of the chosen type, right under it: what is left matters most
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tabular-nums">
                <span
                  className={cn(
                    'inline-flex items-center rounded-full px-2.5 py-0.5 font-semibold',
                    (balance.available || 0) > 0
                      ? 'bg-success-soft text-success-text'
                      : 'bg-warning-soft text-warning-text'
                  )}
                >
                  {t('rq.balanceLeft', { n: balance.available || 0 })}
                </span>
                <span className="text-muted-foreground">
                  {t('rq.balanceUsed', { n: balance.taken || 0 })}
                </span>
              </p>
            )}
          </div>

          {/* Start and end: day + half */}
          <div className="space-y-4 sm:grid sm:grid-cols-2 sm:gap-x-4 sm:space-y-0">
            <div className="space-y-2">
              <FormField
                label={t('rf.startDate')}
                required
                error={validationErrors.startDate}
              >
                <RequestDatePicker
                  value={selectedStartDate}
                  onValueChange={handleStartDateChange}
                />
              </FormField>
              <ShiftChoice
                idPrefix="start"
                label={`${t('rf.startDate')}: ${t('rf.halfDay')}`}
                morning={isMorningStartShiftChecked}
                afternoon={isAfternoonChecked}
                onPick={handleCheckboxStartShift}
              />
            </div>
            <div className="space-y-2">
              <FormField
                label={t('rf.endDate')}
                required
                error={validationErrors.endDate}
              >
                <RequestDatePicker
                  value={selectedEndDate}
                  onValueChange={handleEndDateChange}
                  minDate={selectedStartDate}
                />
              </FormField>
              <ShiftChoice
                idPrefix="end"
                label={`${t('rf.endDate')}: ${t('rf.halfDay')}`}
                morning={isMorningEndChecked}
                afternoon={isAfternoonEndChecked}
                onPick={handleCheckboxEndShift}
              />
            </div>
          </div>

          {/* Computed: duration and approvers (read only) */}
          <Card tone="soft" className="space-y-4 p-4">
            <div>
              <p className="text-sm font-medium text-foreground">
                {t('rf.duration')}
              </p>
              <p
                aria-live="polite"
                className={cn(
                  'mt-1 flex items-center gap-2 tabular-nums',
                  typeof duration === 'number' && duration > 0
                    ? 'text-base font-semibold text-foreground'
                    : typeof duration === 'string' && !isLoadingHolidays
                    ? 'text-sm font-medium text-warning-text' // "Weekend not allowed", "Check the dates"
                    : 'text-sm text-secondary-fg'
                )}
              >
                <Clock
                  size={16}
                  color="currentColor"
                  aria-hidden
                  className="shrink-0 text-muted-foreground"
                />
                {durationText}
              </p>
              {balance &&
                typeof duration === 'number' &&
                duration > (balance.available || 0) && (
                  <p className="mt-2 rounded-lg bg-warning-soft px-3 py-2 text-xs font-medium text-warning-text">
                    {t('rq.overBalance', { n: balance.available || 0 })}
                  </p>
                )}
            </div>
            <div>
              <p
                id="leave-approvers"
                className="mb-1.5 text-sm font-medium text-foreground"
              >
                {t('rf.approver')}
              </p>
              <ApproverList
                labelledBy="leave-approvers"
                names={selectedApprovers.map(
                  (id) =>
                    approvedata.find((a: any) => a.loginId === id)?.managerName
                )}
              />
              {validationErrors.approver && (
                <p
                  role="alert"
                  className="mt-1 text-xs font-medium text-danger-text"
                >
                  {validationErrors.approver}
                </p>
              )}
            </div>
          </Card>

          {/* People in copy (required) */}
          <Fieldset
            legend={
              <>
                {t('req.referrer')}
                <span className="text-danger-text" aria-hidden>
                  {' '}
                  *
                </span>
              </>
            }
            error={validationErrors.referrer}
          >
            {referrerOptions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('req.noReferrer')}
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {referrerOptions.map((o) => {
                  const on = selectedReferrers.includes(o.loginId);
                  return (
                    <button
                      key={o.loginId}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleReferrer(o.loginId)}
                      className={cn(
                        'inline-flex min-h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                        on
                          ? 'border-primary bg-primary-soft text-primary-text'
                          : 'border-border text-secondary-fg hover:bg-gray-50 dark:hover:bg-white/5'
                      )}
                    >
                      {on && (
                        <TickCircle
                          size={16}
                          color="currentColor"
                          variant="Bold"
                          aria-hidden
                        />
                      )}
                      {o.name}
                    </button>
                  );
                })}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {t('req.referrerHint')}
            </p>
          </Fieldset>

          {/* Reason */}
          <FormField
            label={t('rf.reason')}
            required
            error={validationErrors.reason}
            help={t('rq.chars', { n: reasonValue.length, max: 180 })}
          >
            <Textarea
              placeholder={t('rf.reasonLeavePh')}
              value={reasonValue}
              onChange={handleTextChange}
              className="min-h-[80px] resize-y text-base sm:text-sm"
              maxLength={180}
            />
          </FormField>

          {/* Attachment: sick and special leave only */}
          {isFileType && (
            <div>
              <p
                id="leave-attachment"
                className="mb-1.5 text-sm font-medium text-foreground"
              >
                {t('rf.attachment')}
                <span className="text-danger-text" aria-hidden>
                  {' '}
                  *
                </span>
              </p>
              <input
                ref={fileInputRef}
                type="file"
                onChange={handleFileChange}
                hidden
                id="file-upload"
                accept=".pdf,.xls,.xlsx,.doc,.docx,.jpg,.jpeg,.png"
                disabled={isUploading}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  aria-labelledby="leave-attachment leave-attachment-btn"
                  aria-describedby="leave-attachment-help"
                  aria-invalid={!!validationErrors.attachment}
                  className={cn(
                    'min-h-12 w-full border-2 border-dashed sm:w-auto',
                    validationErrors.attachment && 'border-red-600'
                  )}
                >
                  <DocumentUpload size={18} color="currentColor" aria-hidden />
                  <span id="leave-attachment-btn">{t('rf.chooseFile')}</span>
                </Button>
                {(selectedFile || uploadedFileId) && (
                  <span className="inline-flex min-w-0 items-center gap-1 rounded-lg bg-gray-50 py-0.5 pl-3 text-sm text-secondary-fg dark:bg-white/5">
                    <span className="min-w-0 break-all">
                      {selectedFile?.name || uploadedFileId || t('rf.noFile')}
                    </span>
                    <IconButton
                      label={t('rf.removeFile')}
                      variant="ghost"
                      icon={<CloseCircle size={18} color="currentColor" />}
                      onClick={handleRemoveFile}
                      disabled={isUploading || loading}
                    />
                  </span>
                )}
              </div>
              <p
                id="leave-attachment-help"
                className={cn(
                  'mt-1 text-xs',
                  validationErrors.attachment
                    ? 'font-medium text-danger-text'
                    : 'text-muted-foreground'
                )}
                role={validationErrors.attachment ? 'alert' : undefined}
              >
                {validationErrors.attachment || t('rf.attachmentHint')}
              </p>
            </div>
          )}
        </DialogBody>

        <RequestFooter
          onCancel={closeModal}
          onSubmit={handleAddLeaveSubmit}
          submitLabel={t('rf.applyLeave')}
          loading={loading}
          disabled={noApprover}
        />
      </DialogContent>
    </Dialog>
  );
};

/**
 * Morning / afternoon choice for one end of the leave: a two-option segmented radio group
 * (one is always picked). Arrow keys move between the options, as in a native radio group.
 */
function ShiftChoice({
  idPrefix,
  label,
  morning,
  afternoon,
  onPick
}: {
  idPrefix: string;
  label: string;
  morning: boolean;
  afternoon: boolean;
  onPick: (shift: 'MORNING' | 'EVENING') => void;
}) {
  const { t } = useI18n();
  const options = [
    ['MORNING', morning, t('rf.morning')],
    ['EVENING', afternoon, t('rf.afternoon')]
  ] as const;
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key))
      return;
    e.preventDefault();
    const next = morning ? 'EVENING' : 'MORNING';
    onPick(next);
    const el = document.getElementById(
      `${idPrefix}-${next === 'MORNING' ? 'morning' : 'afternoon'}`
    );
    el?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className="grid grid-cols-2 gap-1 rounded-lg border border-input bg-canvas p-1"
    >
      {options.map(([shift, checked, text]) => {
        const id = `${idPrefix}-${
          shift === 'MORNING' ? 'morning' : 'afternoon'
        }`;
        return (
          <button
            key={shift}
            id={id}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            onClick={() => onPick(shift)}
            className={cn(
              'flex min-h-10 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-medium leading-snug transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              checked
                ? 'bg-background text-primary-text shadow-sm ring-1 ring-primary/40'
                : 'text-secondary-fg hover:bg-background/60 hover:text-foreground'
            )}
          >
            <span
              aria-hidden
              className={cn(
                'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2',
                checked
                  ? 'border-primary'
                  : 'border-gray-400 dark:border-gray-500'
              )}
            >
              {checked && <span className="h-2 w-2 rounded-full bg-primary" />}
            </span>
            {text}
          </button>
        );
      })}
    </div>
  );
}

export default AddLeave;
