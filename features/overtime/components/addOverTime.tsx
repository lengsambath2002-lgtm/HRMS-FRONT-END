'use client';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import React, { useEffect, useRef, useState } from 'react';
import { getApprover } from '@/features/requests/api/managerapproved';
import { sendRequest } from '@/features/requests/api/requests';
import { getHolidays } from '@/features/leave/api/leave';
import { Textarea } from '@/components/ui/textarea';
import { IconButton } from '@/components/ui/icon-button';
import { Card } from '@/components/ui/card';
import { Banner } from '@/components/ui/banner';
import { FormField, Fieldset } from '@/components/ui/form-field';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import TimePicker, { TimePickerTrigger } from '@/components/ui/time-picker';
import {
  Popover,
  PopoverTrigger,
  PopoverContent
} from '@/components/ui/popover';
import { Clock, InfoCircle } from 'iconsax-react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select';
import ApproverList from '@/features/requests/components/ApproverList';
import RequestFooter from '@/features/requests/components/RequestFooter';
import RequestDatePicker from '@/features/requests/components/RequestDatePicker';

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
  const startTimeTriggerRef = useRef<HTMLButtonElement>(null);
  const endTimeTriggerRef = useRef<HTMLButtonElement>(null);

  // Get approved manager
  useEffect(() => {
    const fetchManagerApprover = async () => {
      try {
        const response = await getApprover('OVERTIME');
        const payload = response.data.payload;
        const referrenceId = payload?.referrerLoginId?.loginId ?? '';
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

    // The Overtime form's values (POST /v1/requests docId "overtime"); times as HH:mm
    const hhmm = (h: any, m: any) =>
      `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const requestBody = {
      overtimeDate: formatDate(OTselectedDate),
      reason: textValue,
      overTimeType: selectedValue,
      approverLoginId: selectedApprovers,
      referrerLoginIds: referancedata,
      startTime: hhmm(startHour, startMin),
      endTime: hhmm(endHour, endMin)
    };
    setLoading(true);
    try {
      await sendRequest('overtime', requestBody);
      setIsOpen(false);
      // setIsReload(true);
      setIsReload((prev) => !prev);
      toast.success(t('req.overtimeSent'));
    } catch (error: any) {
      setIsReload(false);
      const message = error?.data?.message || error?.response?.data?.message;
      toast.error(message || t('rf.otFailed'));
    } finally {
      setLoading(false);
    }
  };

  // hours and minutes between start and end (0 when the range is not valid)
  const hoursMinutes = (() => {
    if (!startTime || !endTime) return t('rf.otHoursMinutes', { h: 0, m: 0 });
    const [startHour, startMin] = startTime.split(':').map(Number);
    const [endHour, endMin] = endTime.split(':').map(Number);
    const startDate = new Date();
    startDate.setHours(startHour, startMin, 0, 0);
    const endDate = new Date();
    endDate.setHours(endHour, endMin, 0, 0);
    // Invalid range: end before start → show 0, consistent with duration "0.00"
    if (endDate <= startDate) return t('rf.otHoursMinutes', { h: 0, m: 0 });
    const diffMinutes = (endDate.getTime() - startDate.getTime()) / (1000 * 60);
    return t('rf.otHoursMinutes', {
      h: Math.floor(diffMinutes / 60),
      m: Math.floor(diffMinutes % 60)
    });
  })();

  return (
    <Dialog open={isOpen} onOpenChange={closeModal} modal={true}>
      <DialogContent size="md">
        <DialogHeader>
          <div className="flex items-center gap-1">
            <DialogTitle>{t('rf.requestOvertime')}</DialogTitle>
            <Popover open={isShowDuration} onOpenChange={setIsShowDuration}>
              <PopoverTrigger asChild>
                <IconButton
                  label={t('rf.otDayInfo')}
                  tooltip={false}
                  icon={<InfoCircle size={20} color="currentColor" />}
                  className="text-muted-foreground"
                />
              </PopoverTrigger>
              <PopoverContent
                side="bottom"
                align="start"
                sideOffset={6}
                collisionPadding={12}
                className="w-fit max-w-[280px] rounded-2xl border border-border bg-background px-3 py-2 text-sm text-foreground shadow-lg dark:bg-gray-900"
              >
                {t('rf.otDayHint')}
              </PopoverContent>
            </Popover>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-4 py-4">
          {noApprover && <Banner tone="warning">{t('rf.noApproverOt')}</Banner>}

          {/* Overtime type (follows the date, can be changed) */}
          <Select
            value={selectedValue}
            onValueChange={(value) => setSelectedValue(value)}
          >
            <FormField label={t('rf.overtimeType')}>
              <SelectTrigger className="min-w-[170px]">
                <SelectValue placeholder={t('rf.selectOvertimeType')} />
              </SelectTrigger>
            </FormField>
            <SelectContent position="popper" side="bottom" sideOffset={6}>
              {dayOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Date */}
          <FormField
            label={t('rf.selectDate')}
            required
            error={validationErrors.overtimeDate}
          >
            <RequestDatePicker
              value={OTselectedDate}
              onValueChange={handleDateChange}
            />
          </FormField>

          {/* Start and end time */}
          <Fieldset
            legend={
              <>
                {t('rf.selectTime')}
                <span className="text-danger-text" aria-hidden>
                  {' '}
                  *
                </span>
              </>
            }
          >
            <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
              <div
                ref={startTimeRef}
                className="relative min-w-[8.5rem] flex-1"
              >
                <FormField
                  label={t('rf.startTime')}
                  error={validationErrors.startTime}
                >
                  <TimePickerTrigger
                    ref={startTimeTriggerRef}
                    value={startTime}
                    open={startTimePickerOpen}
                    placeholder={t('rf.pickTime')}
                    onClick={() => {
                      setStartTimePickerOpen(!startTimePickerOpen);
                      setEndTimePickerOpen(false);
                    }}
                  />
                </FormField>
                <TimePicker
                  value={startTime}
                  onChange={(time) => handleTimeChange(time, 'start')}
                  isOpen={startTimePickerOpen}
                  onClose={() => setStartTimePickerOpen(false)}
                  triggerRef={startTimeTriggerRef}
                  placement="bottom"
                />
              </div>
              <span
                aria-hidden
                className="pb-2.5 text-sm text-muted-foreground"
              >
                {t('rf.to')}
              </span>
              <div ref={endTimeRef} className="relative min-w-[8.5rem] flex-1">
                <FormField
                  label={t('rf.endTime')}
                  error={validationErrors.endTime}
                >
                  <TimePickerTrigger
                    ref={endTimeTriggerRef}
                    value={endTime}
                    open={endTimePickerOpen}
                    placeholder={t('rf.pickTime')}
                    onClick={() => {
                      setEndTimePickerOpen(!endTimePickerOpen);
                      setStartTimePickerOpen(false);
                    }}
                  />
                </FormField>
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
          </Fieldset>

          {/* Computed: duration and approvers (read only) */}
          <Card tone="soft" className="space-y-4 p-4">
            <div>
              <p className="text-sm font-medium text-foreground">
                {t('rf.duration')}
              </p>
              {/* in working days (1 h = 0.125 day), with the hours next to it */}
              <p
                aria-live="polite"
                className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm tabular-nums text-secondary-fg"
              >
                <span className="inline-flex items-center gap-2">
                  <Clock
                    size={16}
                    color="currentColor"
                    aria-hidden
                    className="shrink-0 text-muted-foreground"
                  />
                  {t('rf.otDays', { n: duration })}
                </span>
                <span className="text-muted-foreground">{hoursMinutes}</span>
              </p>
            </div>
            <div>
              <p
                id="ot-approvers"
                className="mb-1.5 text-sm font-medium text-foreground"
              >
                {t('rf.approver')}
              </p>
              <ApproverList
                labelledBy="ot-approvers"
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

          {/* Reason */}
          <FormField
            label={t('rf.reason')}
            required
            error={validationErrors.reason}
          >
            <Textarea
              placeholder={t('rf.reasonOtPh')}
              value={textValue}
              onChange={handleTextChange}
              className="min-h-[80px] resize-y"
              maxLength={180}
            />
          </FormField>
        </DialogBody>

        <RequestFooter
          onCancel={closeModal}
          onSubmit={handleAddSubmit}
          submitLabel={t('rf.applyOvertime')}
          loading={loading}
          disabled={noApprover}
        />
      </DialogContent>
    </Dialog>
  );
};

export default AddOverTime;
