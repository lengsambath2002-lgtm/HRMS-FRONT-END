'use client';
/**
 * HR admin: correct one attendance day (work hour set, check-in and check-out times).
 * Form pattern (§4.3) in a NextUI Modal: placement auto (bottom sheet on phones), body scrolls,
 * Cancel + Update in the footer. Behaviour and API calls are unchanged.
 */
import React, { useState, useEffect } from 'react';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Select,
  SelectItem
} from '@nextui-org/react';
import { Add } from 'iconsax-react';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { TimePickerTrigger } from '@/components/ui/time-picker';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Skeleton } from '@/components/ui/skeleton';
import { FormSkeleton } from '@/components/ui/skeletons';
import { updateAttendanceWorkHours } from '@/features/attendance/api/attendances';
import toast from 'react-hot-toast';
import {
  getAllWorkHours,
  createHours,
  getAllWorkTypes
} from '@/features/employees/api/userManage';
import TimePicker from '@/components/ui/time-picker';
import TimePickerWithSeconds from '@/components/ui/time-picker-with-seconds';

interface HourSet {
  id: number;
  startTime: string;
  endTime: string;
}

interface WorkType {
  id: number;
  workType: string;
  [key: string]: any;
}

interface UpdateWorkHoursModalProps {
  isOpen: boolean;
  onClose: () => void;
  attendanceData: {
    id: string;
    date: string;
    fullName: string;
    startTime: string;
    endTime: string;
    scanTimeIn?: string;
    scanTimeOut?: string;
  } | null;
  onSuccess: () => void;
}

export default function UpdateWorkHoursModal({
  isOpen,
  onClose,
  attendanceData,
  onSuccess
}: UpdateWorkHoursModalProps) {
  const { t } = useI18n();
  const [hourSets, setHourSets] = useState<HourSet[]>([]);
  const [selectedHourSet, setSelectedHourSet] = useState<string>('');
  const [customStartTime, setCustomStartTime] = useState('');
  const [customEndTime, setCustomEndTime] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingHourSets, setIsLoadingHourSets] = useState(false);
  // Custom work hour creation state
  const [isAddingCustomHour, setIsAddingCustomHour] = useState(false);
  const [showCustomHourInput, setShowCustomHourInput] = useState(false);
  const [customStartHour, setCustomStartHour] = useState('');
  const [customEndHour, setCustomEndHour] = useState('');
  const [showStartTimePicker, setShowStartTimePicker] = useState(false);
  const [showEndTimePicker, setShowEndTimePicker] = useState(false);
  // Work type state
  const [workTypes, setWorkTypes] = useState<WorkType[]>([]);
  const [selectedWorkType, setSelectedWorkType] = useState<string>('');
  const [isLoadingWorkTypes, setIsLoadingWorkTypes] = useState(false);
  // Check-in and check-out time states
  const [scanTimeIn, setScanTimeIn] = useState('');
  const [scanTimeOut, setScanTimeOut] = useState('');
  const [showCheckInTimePicker, setShowCheckInTimePicker] = useState(false);
  const [showCheckOutTimePicker, setShowCheckOutTimePicker] = useState(false);

  // Load hour sets and work types when modal opens
  useEffect(() => {
    if (isOpen) {
      loadHourSets();
      loadWorkTypes();
    }
  }, [isOpen]);

  // Reset form when modal closes or attendance data changes
  useEffect(() => {
    if (isOpen && attendanceData) {
      setCustomStartTime(attendanceData.startTime || '');
      setCustomEndTime(attendanceData.endTime || '');
      setSelectedHourSet('');
      setShowCustomHourInput(false);
      setCustomStartHour('');
      setCustomEndHour('');
      setSelectedWorkType('');
      setScanTimeIn(attendanceData.scanTimeIn || '');
      setScanTimeOut(attendanceData.scanTimeOut || '');
      setShowCheckInTimePicker(false);
      setShowCheckOutTimePicker(false);
    }
  }, [isOpen, attendanceData]);

  // Handle click outside to close overlay
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;

      // Close custom hour input overlay
      if (showCustomHourInput && !target.closest('.custom-hour-overlay')) {
        setShowCustomHourInput(false);
        setCustomStartHour('');
        setCustomEndHour('');
        setShowStartTimePicker(false);
        setShowEndTimePicker(false);
        setSelectedHourSet(''); // Reset selection
      }

      // Close individual time pickers
      if (showStartTimePicker && !target.closest('.time-picker-start')) {
        setShowStartTimePicker(false);
      }

      if (showEndTimePicker && !target.closest('.time-picker-end')) {
        setShowEndTimePicker(false);
      }

      // Close check-in and check-out time pickers
      if (showCheckInTimePicker && !target.closest('.checkin-time-picker')) {
        setShowCheckInTimePicker(false);
      }

      if (showCheckOutTimePicker && !target.closest('.checkout-time-picker')) {
        setShowCheckOutTimePicker(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [
    showCustomHourInput,
    showStartTimePicker,
    showEndTimePicker,
    showCheckInTimePicker,
    showCheckOutTimePicker
  ]);

  const loadHourSets = async () => {
    setIsLoadingHourSets(true);
    try {
      const response = await getAllWorkHours();
      const hourSetsData = response?.payload || [];
      // Map the API response to match our interface
      const mappedHourSets = hourSetsData.map((hourSet: any) => ({
        id: hourSet.id,
        startTime: hourSet.startWorkTime,
        endTime: hourSet.endWorkTime
      }));
      setHourSets(mappedHourSets);
    } catch (error) {
      toast.error(t('team.wh.loadSetsFailed'));
    } finally {
      setIsLoadingHourSets(false);
    }
  };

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
      toast.error(t('team.wh.loadTypesFailed'));
    } finally {
      setIsLoadingWorkTypes(false);
    }
  };

  const handleHourSetChange = (value: string) => {
    setSelectedHourSet(value);
    if (value === 'add_custom') {
      setShowStartTimePicker(false);
      setShowEndTimePicker(false);
      setShowCheckInTimePicker(false);
      setShowCheckOutTimePicker(false);
      setShowCustomHourInput(true);
      return;
    } else {
      const selectedSet = hourSets.find((set) => set.id.toString() === value);
      if (selectedSet) {
        setCustomStartTime(selectedSet.startTime);
        setCustomEndTime(selectedSet.endTime);
      }
    }
  };

  // Add custom work hour
  const handleAddCustomHour = async () => {
    if (customStartHour && customEndHour) {
      // Normalize times for consistent comparison
      const normalizedStart = normalizeTime(customStartHour);
      const normalizedEnd = normalizeTime(customEndHour);

      // Check if work type is selected
      if (!selectedWorkType) {
        toast.error(t('team.wh.needType'));
        return;
      }

      setIsAddingCustomHour(true);
      try {
        const response = await createHours({
          startWorkTime: normalizedStart,
          endWorkTime: normalizedEnd,
          workHourSetId: Number(selectedWorkType)
        });
        // Use the actual ID from the API response
        const actualId = response?.payload?.id;
        if (!actualId) {
          toast.error(t('team.wh.noId'));
          setIsAddingCustomHour(false);
          return;
        }
        const newHourSet = {
          id: actualId,
          startTime: normalizedStart,
          endTime: normalizedEnd
        };
        setHourSets((prev) => [...prev, newHourSet]);

        // Set the new hour set as selected
        setCustomStartTime(normalizedStart);
        setCustomEndTime(normalizedEnd);
        setSelectedHourSet(newHourSet.id.toString());

        // Show success message
        toast.success(t('team.wh.created'));

        // Reset custom input and close overlay
        setCustomStartHour('');
        setCustomEndHour('');
        setSelectedWorkType('');
        setShowCustomHourInput(false);
        setIsAddingCustomHour(false);
      } catch (error: any) {
        const errMsg = error?.message || error?.data?.message;
        toast.error(errMsg);
        setIsAddingCustomHour(false);
      }
    }
  };

  // Cancel custom hour input
  const handleCancelCustomHour = () => {
    setCustomStartHour('');
    setCustomEndHour('');
    setSelectedWorkType('');
    setShowCustomHourInput(false);
    setShowStartTimePicker(false);
    setShowEndTimePicker(false);
  };

  const handleSubmit = async () => {
    if (!attendanceData) return;

    setIsLoading(true);
    try {
      let workHoursData: any = {};

      // Always include hourSetId - either from selection or find current one
      if (selectedHourSet && selectedHourSet !== 'add_custom') {
        // User selected a specific hour set
        workHoursData.hourSetId = Number(selectedHourSet);
      } else if (selectedHourSet === 'add_custom') {
        // If custom hour was added, find the matching hour set
        const matchingHourSet = hourSets.find(
          (hourSet) =>
            hourSet.startTime === customStartTime &&
            hourSet.endTime === customEndTime
        );
        if (matchingHourSet) {
          workHoursData.hourSetId = matchingHourSet.id;
        }
      } else {
        // No hour set selected - find and preserve the current work hours
        const currentStartTime = attendanceData.startTime;
        const currentEndTime = attendanceData.endTime;

        // Find the hour set that matches the current work hours
        const matchingHourSet = hourSets.find((hourSet) => {
          // Normalize times for comparison
          const normalizedCurrentStart = normalizeTime(currentStartTime);
          const normalizedCurrentEnd = normalizeTime(currentEndTime);
          const normalizedHourSetStart = normalizeTime(hourSet.startTime);
          const normalizedHourSetEnd = normalizeTime(hourSet.endTime);
          const matches =
            normalizedCurrentStart === normalizedHourSetStart &&
            normalizedCurrentEnd === normalizedHourSetEnd;
          return matches;
        });

        if (matchingHourSet) {
          workHoursData.hourSetId = matchingHourSet.id;
        } else {
          console.log(
            'No matching hour set found - NOT updating hourSetId to preserve current work hours'
          );
        }
      }

      if (scanTimeIn) {
        workHoursData.scanTimeIn = formatTimeToHHMMSS(scanTimeIn);
      }
      if (scanTimeOut) {
        workHoursData.scanTimeOut = formatTimeToHHMMSS(scanTimeOut);
      }
      await updateAttendanceWorkHours(attendanceData.id, workHoursData);
      toast.success(t('team.wh.updated'));
      onSuccess();
      onClose();
    } catch (error) {
      toast.error(t('team.wh.updateFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  const formatTimeForDisplay = (time: string) => {
    if (!time) return '';
    const [hours, minutes] = time.split(':');
    return `${hours}:${minutes}`;
  };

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

  // Format time to HH:mm:ss format as expected by API
  const formatTimeToHHMMSS = (time: string) => {
    if (!time) return '';
    // If already in HH:mm:ss format, return as is
    if (time.includes(':') && time.split(':').length === 3) {
      return time;
    }
    // If in HH:mm format, add :00 for seconds
    if (time.includes(':') && time.split(':').length === 2) {
      return `${time}:00`;
    }
    return time;
  };

  // Format work type from "PART_TIME" to "Part time"
  const formatWorkType = (workType: string) => {
    if (!workType) return '';
    // Replace underscores and hyphens with spaces, then capitalize first letter of each word
    return workType
      .replace(/[_-]/g, ' ')
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      placement="auto"
      scrollBehavior="inside"
      classNames={{
        base: 'bg-background',
        header: 'border-b border-border',
        body: 'px-4 py-4 sm:px-6 sm:py-5',
        footer: 'border-t border-border'
      }}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span className="text-lg font-semibold text-foreground">
            {t('team.wh.title')}
          </span>
          {attendanceData && (
            <span className="text-sm font-normal text-muted-foreground">
              {attendanceData.fullName} · {attendanceData.date}
            </span>
          )}
        </ModalHeader>
        <ModalBody>
          {isLoadingHourSets ? (
            <FormSkeleton fields={2} buttons={false} className="mb-2" />
          ) : (
            <div className="space-y-5">
              {/* Hour Set Selection */}
              <div className="relative space-y-2">
                <Select
                  label={t('team.wh.hourSet')}
                  labelPlacement="outside"
                  variant="bordered"
                  items={hourSets}
                  placeholder={
                    attendanceData &&
                    attendanceData.startTime &&
                    attendanceData.endTime
                      ? `${formatTimeForDisplay(
                          attendanceData.startTime
                        )} - ${formatTimeForDisplay(attendanceData.endTime)}`
                      : t('team.wh.chooseSet')
                  }
                  selectedKeys={selectedHourSet ? [selectedHourSet] : []}
                  onSelectionChange={(keys) => {
                    const value = Array.from(keys)[0] as string;
                    handleHourSetChange(value);
                    setShowCustomHourInput(false);
                    setShowStartTimePicker(false);
                    setShowEndTimePicker(false);
                    setShowCheckInTimePicker(false);
                    setShowCheckOutTimePicker(false);
                  }}
                  onOpenChange={(open) => {
                    if (open) {
                      setShowCustomHourInput(false);
                      setShowStartTimePicker(false);
                      setShowEndTimePicker(false);
                      setShowCheckInTimePicker(false);
                      setShowCheckOutTimePicker(false);
                    }
                  }}
                  classNames={{
                    listbox: 'max-h-[200px] overflow-y-auto scrollbar-hide'
                  }}
                >
                  {(hourSet: HourSet) => (
                    <SelectItem
                      key={hourSet.id.toString()}
                      textValue={`${formatTimeForDisplay(
                        hourSet.startTime
                      )} - ${formatTimeForDisplay(hourSet.endTime)}`}
                    >
                      {formatTimeForDisplay(hourSet.startTime)} -{' '}
                      {formatTimeForDisplay(hourSet.endTime)}
                    </SelectItem>
                  )}
                </Select>

                {/* Additional option outside the items prop */}
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full justify-start border border-dashed border-primary/40 bg-primary-soft text-primary-text hover:bg-primary-soft"
                  onClick={() => handleHourSetChange('add_custom')}
                  aria-expanded={showCustomHourInput}
                >
                  <Add size={18} color="currentColor" aria-hidden />
                  {t('team.wh.addCustom')}
                </Button>

                {/* Custom hour input panel */}
                {showCustomHourInput && (
                  <div className="custom-hour-overlay space-y-4 rounded-2xl border border-border bg-background p-4 shadow-lg">
                    <div className="grid grid-cols-2 gap-3">
                      {/* Start time */}
                      <div className="time-picker-start relative">
                        <FormField label={t('team.wh.start')}>
                          <TimePickerTrigger
                            value={customStartHour}
                            open={showStartTimePicker}
                            placeholder={t('ui.selectTime')}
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
                        />
                      </div>

                      {/* End time */}
                      <div className="time-picker-end relative">
                        <FormField label={t('team.wh.end')}>
                          <TimePickerTrigger
                            value={customEndHour}
                            open={showEndTimePicker}
                            placeholder={t('ui.selectTime')}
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
                        />
                      </div>
                    </div>

                    {/* Work Type Dropdown */}
                    {isLoadingWorkTypes ? (
                      <Skeleton className="h-10 w-full rounded-lg" />
                    ) : (
                      <Select
                        label={t('team.wh.workType')}
                        labelPlacement="outside"
                        variant="bordered"
                        items={workTypes}
                        placeholder={t('team.wh.chooseType')}
                        selectedKeys={
                          selectedWorkType ? [selectedWorkType] : []
                        }
                        onSelectionChange={(keys) => {
                          const value = Array.from(keys)[0] as string;
                          setSelectedWorkType(value);
                        }}
                        classNames={{
                          listbox:
                            'max-h-[200px] overflow-y-auto scrollbar-hide'
                        }}
                      >
                        {(workType: WorkType) => {
                          const formattedWorkType = formatWorkType(
                            workType.workType
                          );
                          return (
                            <SelectItem
                              key={workType.id.toString()}
                              textValue={formattedWorkType}
                            >
                              {formattedWorkType}
                            </SelectItem>
                          );
                        }}
                      </Select>
                    )}

                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={handleCancelCustomHour}
                      >
                        {t('team.wh.cancel')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleAddCustomHour}
                        disabled={
                          !customStartHour ||
                          !customEndHour ||
                          !selectedWorkType
                        }
                        loading={isAddingCustomHour}
                      >
                        {t('team.wh.add')}
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Check-in and Check-out Time Section */}
              <div className="grid grid-cols-1 gap-4 border-t border-border pt-5 sm:grid-cols-2">
                {/* Check-in Time */}
                <div className="checkin-time-picker relative">
                  <FormField label={t('team.wh.checkIn')}>
                    <TimePickerTrigger
                      value={scanTimeIn}
                      open={showCheckInTimePicker}
                      placeholder={t('ui.selectTime')}
                      onClick={() => {
                        setShowCheckInTimePicker(!showCheckInTimePicker);
                        setShowCheckOutTimePicker(false);
                      }}
                    />
                  </FormField>
                  <TimePickerWithSeconds
                    value={scanTimeIn}
                    onChange={setScanTimeIn}
                    isOpen={showCheckInTimePicker}
                    onClose={() => setShowCheckInTimePicker(false)}
                  />
                </div>

                {/* Check-out Time */}
                <div className="checkout-time-picker relative">
                  <FormField label={t('team.wh.checkOut')}>
                    <TimePickerTrigger
                      value={scanTimeOut}
                      open={showCheckOutTimePicker}
                      placeholder={t('ui.selectTime')}
                      onClick={() => {
                        setShowCheckOutTimePicker(!showCheckOutTimePicker);
                        setShowCheckInTimePicker(false);
                      }}
                    />
                  </FormField>
                  <TimePickerWithSeconds
                    value={scanTimeOut}
                    onChange={setScanTimeOut}
                    isOpen={showCheckOutTimePicker}
                    onClose={() => setShowCheckOutTimePicker(false)}
                  />
                </div>
              </div>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button
            type="button"
            variant="secondary"
            onClick={onClose}
            disabled={isLoading}
          >
            {t('team.wh.cancel')}
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            loading={isLoading}
            disabled={isLoadingHourSets}
          >
            {t('team.wh.update')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
