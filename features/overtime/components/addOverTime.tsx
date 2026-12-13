'use client';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import React, { useEffect, useRef, useState } from 'react';
import { getApprover } from '@/features/requests/api/managerapproved';
import { addOverTime } from '@/features/overtime/api/overTime';
import { getHolidays } from '@/features/leave/api/leave';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import TimePicker from '@/components/ui/time-picker';
import { Spinner } from '@nextui-org/react';
import { MessageDialog } from '@/components/ui/message-dialog';
import { sendWebPushNotification } from '@/features/notifications/api/notification';
import { DatePickerInput } from '@/components/datecustom/DatePickerInput';
import {
  Popover,
  PopoverTrigger,
  PopoverContent
} from '@/components/ui/popover';
import { Note, InfoCircle } from 'iconsax-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import { getAssetPath } from '@/lib/utils';
import Image from 'next/image';
/** Values of an earlier (cancelled or rejected) request, to send it again. */
export type OvertimePrefill = {
  overtimeDate?: string;
  startTime?: string;
  endTime?: string;
  reason?: string;
};

const AddOverTime = ({
  isOpen,
  setIsOpen,
  setIsReload,
  prefill
}: {
  isOpen: boolean;
  setIsOpen: any;
  setIsReload: React.Dispatch<React.SetStateAction<boolean>>;
  prefill?: OvertimePrefill | null;
}) => {
  const { t } = useI18n();
  const [currentDate, setCurrentDate] = useState('');
  const [OTselectedDate, setSelectedDate] = useState<Date | undefined>(
    undefined
  );

  const [approvedata, setData] = useState<any[]>([]);
  const [referancedata, setreference] = useState<any>('');
  const [loading, setLoading] = useState(false);
  const [selectedApprovers, setSelectedApprovers] = useState<string[]>([]);
  // no manager above this person: requests would be refused, so say so before they fill the form
  const [noApprover, setNoApprover] = useState(false);
  const [isShowDuration, setIsShowDuration] = useState(false);
  const [selectedValue, setSelectedValue] = useState('WEEK_DAY');
  const dayOptions = [
    { value: 'WEEK_DAY', label: t('rf.weekday') },
    { value: 'HOLIDAY', label: t('rf.holiday') },
    { value: 'WEEKEND', label: t('rf.weekend') }
  ];

  const [startTimePickerOpen, setStartTimePickerOpen] = useState(false);
  const [endTimePickerOpen, setEndTimePickerOpen] = useState(false);
  const startTimeRef = useRef<HTMLDivElement>(null);
  const endTimeRef = useRef<HTMLDivElement>(null);
  const startTimeTriggerRef = useRef<HTMLDivElement>(null);
  const endTimeTriggerRef = useRef<HTMLDivElement>(null);

  // Message dialog state
  const [messageDialogOpen, setMessageDialogOpen] = useState(false);
  const [messageDialogType, setMessageDialogType] = useState<
    'success' | 'error'
  >('success');
  const [messageDialogText, setMessageDialogText] = useState('');

  // Get approved manager
  useEffect(() => {
    const fetchManagerApprover = async () => {
      try {
        const response = await getApprover('OVERTIME');
        const payload = response.data.payload;
        const referrenceId = payload.referrerLoginId.loginId;
        const mappedManagers = payload?.managers?.map((manager: any) => ({
          managerId: manager.managerId,
          managerName: manager.managerName,
          loginId: manager.loginId,
          relationshipType: manager.relationshipType,
          fullName: '',
          position: '',
          department: ''
        }));

        const newPayload = [...(mappedManagers || [])];
        setData(newPayload);
        setreference(referrenceId);
        const existingManagerIds = mappedManagers.map((m: any) => m.loginId);
        setSelectedApprovers(existingManagerIds);
        setNoApprover(existingManagerIds.length === 0);
      } catch (error) {
        // console.error('Error fetching manager approver:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchManagerApprover();
  }, []);

  const handleDateChange = (date: Date | undefined) => {
    setSelectedDate(date);
    // Clear validation error when user selects a date
    if (date && validationErrors.overtimeDate) {
      setValidationErrors((prev) => ({ ...prev, overtimeDate: undefined }));
    }
  };

  // Auto-select overtime type based on selected date (weekday/weekend/holiday)
  useEffect(() => {
    const updateOvertimeType = async () => {
      if (!OTselectedDate) return;

      const dateStr = format(OTselectedDate, 'yyyy-MM-dd');

      try {
        const res = await getHolidays(dateStr, dateStr);
        const holidays =
          res?.data?.payload?.map((h: any) => h.date as string) || [];
        const isHoliday = holidays.includes(dateStr);

        if (isHoliday) {
          setSelectedValue('HOLIDAY');
          return;
        }
      } catch (error) {
        // If holiday lookup fails, fall back to weekday/weekend logic
      }

      const day = OTselectedDate.getDay();
      if (day === 0 || day === 6) {
        setSelectedValue('WEEKEND');
      } else {
        setSelectedValue('WEEK_DAY');
      }
    };

    updateOvertimeType();
  }, [OTselectedDate]);

  const closeModal = () => setIsOpen(false);
  //const currentDate = new Date().toISOString().split('T')[0];

  useEffect(() => {
    // Create a new Date object
    const now = new Date();

    // Format the date to YYYY-MM-DD
    const formattedDate = now.toISOString().split('T')[0];

    // Set the formatted date in state
    setCurrentDate(formattedDate);
  }, []);

  // Click anywhere to close time picker dropdowns
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        startTimeRef.current &&
        !startTimeRef.current.contains(event.target as Node)
      ) {
        setStartTimePickerOpen(false);
      }
      if (
        endTimeRef.current &&
        !endTimeRef.current.contains(event.target as Node)
      ) {
        setEndTimePickerOpen(false);
      }
    }

    if (startTimePickerOpen || endTimePickerOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    } else {
      document.removeEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [startTimePickerOpen, endTimePickerOpen]);

  const [textValue, setTextValue] = useState('');

  const handleTextChange = (e: any) => {
    setTextValue(e.target.value); // Update state with the new value
    // Clear validation error when user types
    if (e.target.value.trim() && validationErrors.reason) {
      setValidationErrors((prev) => ({ ...prev, reason: undefined }));
    }
  };

  // Add validation state
  const [validationErrors, setValidationErrors] = useState<{
    overtimeDate?: string;
    reason?: string;
    startTime?: string;
    endTime?: string;
    approver?: string;
  }>({});

  // Validation function
  const validateForm = () => {
    const errors: typeof validationErrors = {};

    // Check if overtime date is selected
    if (!OTselectedDate) {
      errors.overtimeDate = t('rf.errOtDate');
    }

    // Check if reason is provided and not empty
    if (!textValue || textValue.trim().length === 0) {
      errors.reason = t('rf.errOtReason');
    }

    // Check if start time is provided
    if (!startTime) {
      errors.startTime = t('rf.errStartTime');
    }

    // Check if end time is provided
    if (!endTime) {
      errors.endTime = t('rf.errEndTime');
    } else if (startTime) {
      const [sh, sm] = startTime.split(':').map(Number);
      const [eh, em] = endTime.split(':').map(Number);
      const startD = new Date();
      startD.setHours(sh, sm, 0, 0);
      const endD = new Date();
      endD.setHours(eh, em, 0, 0);
      if (endD <= startD) {
        errors.endTime = t('rf.errEndAfter');
      }
    }

    // Check if at least one approver is selected
    // if (selectedApprovers.length === 0) {
    //   errors.approver = 'Please select at least one approver';
    // }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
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
  const getCurrentTime = () => {
    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
  };

  const [startTime, setStartTime] = useState(getCurrentTime());
  const [endTime, setEndTime] = useState(getCurrentTime());
  const [startHour, setStartHour] = useState(startTime.split(':')[0]);
  const [startMin, setStartMin] = useState(startTime.split(':')[1]);
  const [endHour, setEndHour] = useState(endTime.split(':')[0]);
  const [endMin, setEndMin] = useState(endTime.split(':')[1]);
  const [error, setError] = useState('');
  const [duration, setDuration] = useState('0.00');

  const calculateDuration = () => {
    if (!startTime || !endTime) {
      setDuration('0.00');
      return;
    }

    const [startHour, startMin] = startTime.split(':').map(Number);
    const [endHour, endMin] = endTime.split(':').map(Number);

    const startDate = new Date();
    startDate.setHours(startHour, startMin, 0);

    const endDate = new Date();
    endDate.setHours(endHour, endMin, 0);

    if (endDate < startDate) {
      // setError('End time must be after start time.');
      setDuration('0.00');
      return;
    }

    const diffMs = endDate.getTime() - startDate.getTime();
    const diffMinutes = diffMs / (1000 * 60);
    const hours = diffMinutes / 60;

    const durationValue = (hours * 0.125).toFixed(2);
    setDuration(durationValue);
    setError('');
  };

  useEffect(() => {
    calculateDuration();
  }, [startTime, endTime]);

  // "Send again": start from the earlier request (the type follows from the date)
  useEffect(() => {
    if (!isOpen || !prefill) return;
    if (prefill.overtimeDate) {
      const [y, m, d] = prefill.overtimeDate
        .split('T')[0]
        .split('-')
        .map(Number);
      if (y && m && d) setSelectedDate(new Date(y, m - 1, d));
    }
    const hm = (t?: string) => {
      const m = /^(\d{1,2}):(\d{2})/.exec(t ?? '');
      return m ? `${m[1].padStart(2, '0')}:${m[2]}` : null;
    };
    const st = hm(prefill.startTime),
      et = hm(prefill.endTime);
    if (st) {
      setStartTime(st);
      setStartHour(st.split(':')[0]);
      setStartMin(st.split(':')[1]);
    }
    if (et) {
      setEndTime(et);
      setEndHour(et.split(':')[0]);
      setEndMin(et.split(':')[1]);
    }
    setTextValue(prefill.reason ?? '');
  }, [isOpen, prefill]);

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

  const handleTimeChange = (newValue: string, type: 'start' | 'end') => {
    const [hour, minute] = newValue.split(':');

    if (type === 'start') {
      setStartTime(newValue);
      setStartHour(hour);
      setStartMin(minute);
      // Clear validation error when user selects start time
      if (newValue && validationErrors.startTime) {
        setValidationErrors((prev) => ({ ...prev, startTime: undefined }));
      }
      calculateDuration(); // Will use updated state on next render
    } else {
      const [startHourNum, startMinNum] = startTime.split(':').map(Number);
      const endDate = new Date();
      endDate.setHours(Number(hour), Number(minute));

      const startDate = new Date();
      startDate.setHours(startHourNum, startMinNum);

      if (endDate <= startDate) {
        setValidationErrors((prev) => ({
          ...prev,
          endTime: t('rf.errEndAfter')
        }));
        // Keep the selected time in state so user can reopen picker and change it
        setEndTime(newValue);
        setEndHour(hour);
        setEndMin(minute);
        setDuration('0.00');
        return;
      }

      setEndTime(newValue);
      setEndHour(hour);
      setEndMin(minute);
      // Clear validation error when user selects valid end time
      if (newValue && validationErrors.endTime) {
        setValidationErrors((prev) => ({ ...prev, endTime: undefined }));
      }
      calculateDuration(); // Also works here
    }
  };

  const handleAddSubmit = async () => {
    // Validate form before submitting
    if (!validateForm()) {
      return; // Stop submission if validation fails
    }

    const requestBody = {
      requestDate: currentDate,
      overtimeDate: formatDate(OTselectedDate),
      reason: textValue,
      overTimeType: selectedValue,
      approverLoginId: selectedApprovers,
      referrerLoginIds: referancedata,
      start_time: {
        hour: startHour,
        minute: startMin
      },
      end_time: {
        hour: endHour,
        minute: endMin
      }
    };
    setLoading(true);
    let approverIds: Array<number> = [];
    approvedata.map((item: any) => {
      if (item.loginId == selectedApprovers) {
        console.log({ item });
        approverIds.push(item.managerId);
      }
    });
    try {
      const response = await addOverTime(requestBody);
      setIsOpen(false);
      // setIsReload(true);
      setIsReload((prev) => !prev);
      toast.success('Overtime request submitted successfully.');
      // if (approverIds.length > 0) {
      //   await sendWebPushNotification({
      //     title: t('rf.requestOvertime'),
      //     body: 'You have a new Request Overtime',

      //     icon: '/logo/kosign.png',
      //     badge: '/logo/kosign.png',
      //     url: '/summary/overtime',
      //     image: null,
      //     userIds: approverIds
      //   });
      // }
    } catch (error: any) {
      setIsReload(false);
      const message = error.data.message;
      setMessageDialogType('error');
      setMessageDialogText(
        message || 'An error occurred while submitting the overtime request.'
      );
      setMessageDialogOpen(true);
    } finally {
      setLoading(false);
    }
  };

  const closeMessageDialog = () => {
    setMessageDialogOpen(false);
  };

  return (
    <>
      {/* Main Overtime Request Dialog */}
      <Dialog open={isOpen} onOpenChange={closeModal} modal={true}>
        <DialogContent className="max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto rounded-xl p-0 shadow-xl dark:bg-[#1c1c1e]/90 sm:w-full md:w-auto md:max-w-2xl">
          {/* Header */}
          {/* <DialogHeader className="w-full rounded-t-lg bg-[#F4F4F5] py-[16px] text-[16px] dark:bg-[#222222]">
            <div className="flex items-center justify-center">
              <DialogTitle className="text-center text-[16px]">
                {t('rf.requestOvertime')}
              </DialogTitle>
            </div>
          </DialogHeader> */}
          <div className="flex items-center gap-2 px-4 py-5">
            <DialogTitle className="text-[18px]">
              {t('rf.requestOvertime')}
            </DialogTitle>

            <Popover open={isShowDuration} onOpenChange={setIsShowDuration}>
              {/* hover with a mouse, tap on a touch screen. Pointer events, not mouse events: a tap
                  also fires a fake mouseenter, which opened the hint just before the tap closed it. */}
              <PopoverTrigger
                asChild
                onPointerEnter={(e) =>
                  e.pointerType === 'mouse' && setIsShowDuration(true)
                }
                onPointerLeave={(e) =>
                  e.pointerType === 'mouse' && setIsShowDuration(false)
                }
              >
                <button
                  type="button"
                  aria-label={t('rf.otDayHint')}
                  className="rounded-full p-0.5 text-gray-400 hover:text-[#596AF4]"
                >
                  <InfoCircle size="20" />
                </button>
              </PopoverTrigger>

              <PopoverContent
                side="bottom"
                align="start"
                sideOffset={6}
                alignOffset={-8}
                collisionPadding={12}
                onPointerEnter={(e) =>
                  e.pointerType === 'mouse' && setIsShowDuration(true)
                }
                onPointerLeave={(e) =>
                  e.pointerType === 'mouse' && setIsShowDuration(false)
                }
                className="relative w-fit max-w-[280px] rounded-lg border bg-white px-3 py-2 text-sm shadow-md"
              >
                <div className="absolute -top-1.5 left-4 h-3 w-3 rotate-45 border-l border-t bg-white" />
                <span className="dark:bg-background dark:text-white">
                  {t('rf.otDayHint')}
                </span>
              </PopoverContent>
            </Popover>
          </div>

          {/* Body */}
          <div className="space-y-4 px-4">
            {/* Overtime Type Section */}
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-0">
              <label className="min-w-[100px] text-sm font-medium text-black dark:text-white sm:pt-2 sm:font-normal">
                {t('rf.overtimeType')}
              </label>
              <div className="flex-1">
                <Select
                  value={selectedValue}
                  onValueChange={(value) => setSelectedValue(value)}
                >
                  <SelectTrigger className="w-full rounded-lg border border-gray-200 focus:ring-0">
                    <SelectValue placeholder={t('rf.selectOvertimeType')} />
                  </SelectTrigger>
                  <SelectContent
                    position="popper"
                    side="bottom"
                    sideOffset={6}
                    avoidCollisions={false}
                    className="z-[9999] rounded-xl bg-white shadow-xl dark:border dark:bg-background dark:text-white"
                  >
                    {dayOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Date Section */}
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-0">
              <label className="min-w-[100px] text-sm font-medium text-black dark:text-white sm:pt-2 sm:font-normal">
                {t('rf.selectDate')} <span className="text-red-500">*</span>
              </label>
              <div className="flex-1">
                {/* <DatePickerDemo
                  value={OTselectedDate}
                  onValueChange={handleDateChange}
                  renderTrigger={(date) => (
                    <div
                      className={`flex w-full cursor-pointer items-center gap-4 rounded-[8px] border px-[10px] py-1.5 text-sm hover:bg-[#F4F4F5] ${
                        validationErrors.overtimeDate
                          ? 'border-red-500 bg-red-50'
                          : 'bg-white dark:bg-background'
                      }`}
                    >
                      <img
                        src="/svg/calendaricon2.svg"
                        alt="custom calendar"
                        className="h-4 w-4 dark:invert"
                      />
                      <span className="text-sm text-gray-500 dark:text-white">
                        {date ? format(date, 'MMM d, yyyy') : t('rf.pickDate')}
                      </span>
                    </div>
                  )}
                /> */}
                <DatePickerInput
                  value={OTselectedDate}
                  onValueChange={handleDateChange}
                  className="w-full"
                />
                {validationErrors.overtimeDate && (
                  <div className="mt-2">
                    <p className="text-sm text-red-500">
                      {validationErrors.overtimeDate}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Select Time Section */}
            <div className="mb-2 flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-0">
              <label className="min-w-[100px] text-sm font-medium text-black dark:text-white sm:pt-2 sm:font-normal">
                {t('rf.selectTime')} <span className="text-red-500">*</span>
              </label>
              <div className="flex-1">
                <div className="flex items-center justify-start gap-1">
                  {/* Start time */}
                  <div ref={startTimeRef} className="relative">
                    <div
                      ref={startTimeTriggerRef}
                      className={`flex w-[128px] cursor-pointer items-center justify-between rounded-[8px] border px-[9px] sm:w-[140px] ${
                        validationErrors.startTime
                          ? 'border-red-500 bg-red-50'
                          : 'dark:bg-background'
                      }`}
                      onClick={() => {
                        setStartTimePickerOpen(!startTimePickerOpen);
                        setEndTimePickerOpen(false);
                      }}
                    >
                      <div className="cursor-pointer">
                        <Image
                          src={getAssetPath('/svg/timeicon.svg')}
                          alt="clock icon"
                          width={26}
                          height={26}
                          className="dark:invert"
                        />
                      </div>

                      <span className="min-w-0 flex-1 py-1.5 text-end text-sm text-gray-500 dark:text-white">
                        {startTime || t('rf.pickTime')}
                      </span>
                    </div>
                    <TimePicker
                      value={startTime}
                      onChange={(time) => handleTimeChange(time, 'start')}
                      isOpen={startTimePickerOpen}
                      onClose={() => setStartTimePickerOpen(false)}
                      triggerRef={startTimeTriggerRef}
                      placement="bottom"
                    />
                  </div>

                  <p className="px-2 text-sm text-black dark:text-white">to</p>

                  {/* End time */}
                  <div ref={endTimeRef} className="relative">
                    <div
                      ref={endTimeTriggerRef}
                      className={`flex w-[128px] cursor-pointer items-center justify-between rounded-[8px] border px-[9px] dark:bg-background sm:w-[140px] ${
                        validationErrors.endTime
                          ? 'border-red-500 bg-red-50'
                          : 'dark:bg-background'
                      }`}
                      onClick={() => {
                        setEndTimePickerOpen(!endTimePickerOpen);
                        setStartTimePickerOpen(false);
                      }}
                    >
                      <div className="cursor-pointer">
                        <Image
                          src={getAssetPath('/svg/timeicon.svg')}
                          alt="clock icon"
                          width={26}
                          height={26}
                          className="dark:invert"
                        />
                      </div>

                      <span className="min-w-0 flex-1 py-1.5 text-end text-sm text-gray-500 dark:text-white">
                        {endTime || t('rf.pickTime')}
                      </span>
                    </div>
                    <TimePicker
                      value={endTime}
                      onChange={(time) => handleTimeChange(time, 'end')}
                      isOpen={endTimePickerOpen}
                      onClose={() => setEndTimePickerOpen(false)}
                      triggerRef={endTimeTriggerRef}
                      placement="bottom"
                    />
                  </div>
                </div>
                {/* Show validation errors for time fields */}
                {(validationErrors.startTime || validationErrors.endTime) && (
                  <div className="mt-2">
                    {validationErrors.startTime && (
                      <p className="text-sm text-red-500">
                        {validationErrors.startTime}
                      </p>
                    )}
                    {validationErrors.endTime && (
                      <p className="text-sm text-red-500">
                        {validationErrors.endTime}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Duration Section */}
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-0">
              <label className="min-w-[100px] text-sm font-medium text-black dark:text-white sm:pt-2 sm:font-normal">
                {t('rf.duration')}
              </label>
              <div className="mb-1 flex-1">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="flex w-[140px] cursor-default items-center justify-between truncate rounded-lg border px-[10px] py-1.5 dark:bg-background">
                    <Image
                      src={getAssetPath('/svg/timeicon.svg')}
                      alt="svg"
                      width={16}
                      height={16}
                      className="dark:invert"
                    />
                    {/* in working days (1 h = 0.125 day); the hours are shown next to it */}
                    <span className="text-sm text-gray-500 dark:text-white">
                      {t('rf.otDays', { n: duration })}
                    </span>
                  </div>

                  {/* <div className="text-center">
                    <span className="block text-sm text-black text-opacity-70 dark:text-white">
                      0.125 for 1h if you work 8h/day
                    </span>
                  </div> */}
                  {/* show OT Duration UI in hours and minutes eg. 8hours 0minute*/}
                  <div className="flex items-center gap-2">
                    <p className="text-sm text-black dark:text-white">
                      {startTime && endTime
                        ? (() => {
                            const [startHour, startMin] = startTime
                              .split(':')
                              .map(Number);
                            const [endHour, endMin] = endTime
                              .split(':')
                              .map(Number);

                            const startDate = new Date();
                            startDate.setHours(startHour, startMin, 0, 0);

                            const endDate = new Date();
                            endDate.setHours(endHour, endMin, 0, 0);

                            // Invalid range: end before start → show 0, consistent with duration "0.00"
                            if (endDate <= startDate) {
                              return t('rf.otHoursMinutes', { h: 0, m: 0 });
                            }

                            const diffMs =
                              endDate.getTime() - startDate.getTime();
                            const diffMinutes = diffMs / (1000 * 60);
                            const hours = Math.floor(diffMinutes / 60);
                            const minutes = Math.floor(diffMinutes % 60);

                            return t('rf.otHoursMinutes', {
                              h: hours,
                              m: minutes
                            });
                          })()
                        : t('rf.otHoursMinutes', { h: 0, m: 0 })}
                    </p>
                  </div>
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
                  <div className="flex w-full items-center justify-between rounded-[8px] py-1.5 text-sm text-black dark:bg-background dark:text-white">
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
                        <div className="flex items-center gap-3 px-3">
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
              <div className="flex-1">
                <Textarea
                  placeholder={t('rf.reasonOtPh')}
                  value={textValue}
                  onChange={handleTextChange}
                  className={`flex-0 min-h-[80px] resize-y border border focus-visible:ring-0 focus-visible:ring-gray-200 dark:border dark:bg-background ${
                    validationErrors.reason
                      ? 'border-red-500 bg-red-50'
                      : 'dark:border'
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
                  {/* <label className="ml-auto text-sm text-black dark:text-white">
                    {textValue.length} / 180
                  </label> */}
                </div>
              </div>
            </div>
          </div>

          {/* Footer */}
          {/* <DialogFooter className="flex justify-end space-x-4 px-4">
            <Button
              onClick={closeModal}
              className="rounded-[8px] border border-[#E4E4E7] bg-transparent px-4 py-2 text-black hover:bg-[#E4E4E7] focus:bg-[#E4E4E7] dark:text-white"
            >
              {t('rf.cancel')}
            </Button>
            <Button
              onClick={handleAddSubmit}
              disabled={loading}
              className="hover:bg-primary-dark rounded-[8px] border border-[#E4E4E7] text-white hover:bg-[#E4E4E7] focus:bg-[#E4E4E7] disabled:cursor-not-allowed disabled:opacity-50 dark:text-black"
            >
              {loading ? t('rf.submitting') : t('rf.applyOvertime')}
            </Button>
          </DialogFooter> */}
          {noApprover && (
            <div className="mx-4 mb-1 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
              {t('rf.noApproverOt')}
            </div>
          )}
          <div className="sticky bottom-0 z-10 flex items-center justify-end gap-2 px-4 py-5 backdrop-blur-md dark:bg-background">
            <Button
              type="button"
              variant="outline"
              onClick={closeModal}
              className="h-8 rounded-lg"
            >
              {t('rf.cancel')}
            </Button>
            <Button
              onClick={handleAddSubmit}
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
                t('rf.applyOvertime')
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

export default AddOverTime;
