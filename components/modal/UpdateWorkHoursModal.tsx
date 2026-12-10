'use client';
import { tx } from '@/lib/i18n/tableKm';
import React, { useState, useEffect } from 'react';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button,
  Input,
  Select,
  SelectItem,
  Spinner
} from '@nextui-org/react';
import { updateAttendanceWorkHours } from '@/backend/attendances';
import toast from 'react-hot-toast';
import {
  getAllWorkHours,
  createHours,
  getAllWorkTypes
} from '@/backend/userManage';
import TimePicker from '@/components/ui/time-picker';
import TimePickerWithSeconds from '@/components/ui/time-picker-with-seconds';
import { getAssetPath } from '@/lib/utils';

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
      toast.error('Failed to load hour sets');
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
      toast.error('Failed to load work types');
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
        toast.error('Please select a work type');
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
          toast.error('Failed to get ID from created work hours');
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
        toast.success('Work hours created successfully!');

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
      toast.success('Work hours updated successfully');
      onSuccess();
      onClose();
    } catch (error) {
      toast.error('Failed to update work hours');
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
      size="sm"
      classNames={{
        base: 'bg-white dark:bg-background',
        header: 'border-b border-gray-200 dark:border-gray-700',
        body: 'py-5',
        footer: 'border-t border-gray-200 dark:border-gray-700'
      }}
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <h3 className="text-lg font-semibold">{tx('Update Work Hours')}</h3>
          {attendanceData && (
            <p className="text-sm text-gray-600 dark:text-gray-400">
              {attendanceData.fullName} - {attendanceData.date}
            </p>
          )}
        </ModalHeader>
        <ModalBody>
          {isLoadingHourSets ? (
            <div className="flex justify-center py-4">
              <div
                className="h-4 w-4 animate-spin rounded-full border-b-2 border-blue-600"
                aria-hidden
              />
            </div>
          ) : (
            <div className="mb-2 space-y-2">
              {/* Hour Set Selection */}
              <div>
                <label className="mb-2 block text-sm font-medium">
                  {tx('Select Work Hour Set')}
                </label>
                <div className="relative">
                  <Select
                    items={hourSets}
                    placeholder={
                      attendanceData &&
                      attendanceData.startTime &&
                      attendanceData.endTime
                        ? `${formatTimeForDisplay(
                            attendanceData.startTime
                          )} - ${formatTimeForDisplay(attendanceData.endTime)}`
                        : 'Choose a work hour set'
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
                      trigger: 'border-gray-300 dark:border-gray-600',
                      listbox:
                        'max-h-[200px] overflow-y-auto [&_svg]:hidden scrollbar-hide'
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

                  {/* Additional options outside the items prop */}
                  <div className="mt-2 space-y-1">
                    <Button
                      size="sm"
                      variant="light"
                      className="w-full justify-start rounded-lg border border-dashed border-blue-300 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-600 transition-all hover:border-blue-400 hover:bg-blue-100 hover:text-blue-700 dark:bg-background"
                      onPress={() => handleHourSetChange('add_custom')}
                    >
                      <svg
                        className="mr-2 h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 4v16m8-8H4"
                        />
                      </svg>
                      {tx('Add Custom Work Hour')}
                    </Button>
                  </div>

                  {/* Custom hour input overlay */}
                  {showCustomHourInput && (
                    <div className="custom-hour-overlay left-0 right-0 top-full z-50 mt-1 rounded-lg border border-gray-300 bg-white shadow-lg dark:border-gray-700 dark:bg-background">
                      <div className="p-3">
                        <div className="mb-3 flex items-center justify-between">
                          {/* Start time */}
                          <div className="time-picker-start relative">
                            <div
                              className="flex w-[100px] cursor-pointer items-center justify-between rounded-[8px] border border-[#E4E4E7] px-[9px]"
                              onClick={() => {
                                setShowStartTimePicker(!showStartTimePicker);
                              }}
                            >
                              <div className="cursor-pointer">
                                <img
                                  src={getAssetPath('/svg/timeicon.svg')}
                                  alt="clock icon"
                                  className="h-4 w-4 dark:invert"
                                />
                              </div>
                              <span className="py-1.5 text-end text-sm font-normal">
                                {customStartHour ? customStartHour : 'Select'}
                              </span>
                            </div>
                            <TimePicker
                              value={customStartHour}
                              onChange={setCustomStartHour}
                              isOpen={showStartTimePicker}
                              onClose={() => setShowStartTimePicker(false)}
                            />
                          </div>

                          <p className="text-sm text-gray-600">to</p>

                          {/* End time */}
                          <div className="time-picker-end relative">
                            <div
                              className="flex w-[100px] cursor-pointer items-center justify-between rounded-[8px] border border-[#E4E4E7] px-[9px]"
                              onClick={() => {
                                setShowEndTimePicker(!showEndTimePicker);
                              }}
                            >
                              <div className="cursor-pointer">
                                <img
                                  src={getAssetPath('/svg/timeicon.svg')}
                                  alt="clock icon"
                                  className="h-4 w-4 dark:invert"
                                />
                              </div>
                              <span className="py-1.5 text-end text-sm font-normal">
                                {customEndHour ? customEndHour : 'Select'}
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

                        {/* Work Type Dropdown */}
                        <div className="mb-3">
                          <label className="mb-2 block text-sm font-medium text-gray-700 dark:text-gray-300">
                            {tx('Work Type')}
                          </label>
                          {isLoadingWorkTypes ? (
                            <div className="flex justify-center py-2">
                              <div
                                className="h-4 w-4 animate-spin rounded-full border-b-2 border-blue-600"
                                aria-hidden
                              />
                            </div>
                          ) : (
                            <Select
                              items={workTypes}
                              placeholder={tx('Select work type')}
                              selectedKeys={
                                selectedWorkType ? [selectedWorkType] : []
                              }
                              onSelectionChange={(keys) => {
                                const value = Array.from(keys)[0] as string;
                                setSelectedWorkType(value);
                              }}
                              classNames={{
                                trigger: 'border-gray-300 dark:border-gray-600',
                                listbox:
                                  'max-h-[200px] overflow-y-auto [&_svg]:hidden scrollbar-hide'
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
                        </div>

                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="bordered"
                            onPress={handleCancelCustomHour}
                            className="h-8 min-w-[60px] rounded-lg border"
                          >
                            {tx('Cancel')}
                          </Button>
                          <Button
                            size="sm"
                            color="primary"
                            variant="flat"
                            onPress={handleAddCustomHour}
                            isDisabled={
                              isAddingCustomHour ||
                              !customStartHour ||
                              !customEndHour ||
                              !selectedWorkType
                            }
                            isLoading={isAddingCustomHour}
                            className="min-w-[60px] bg-blue-500 text-white"
                          >
                            {isAddingCustomHour ? 'Adding...' : 'Add'}
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Check-in and Check-out Time Section */}
              <div className="mt-6 space-y-4">
                <div className="border-t border-gray-200 pt-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {/* Check-in Time */}
                    <div>
                      <label className="mb-2 block text-sm font-medium text-gray-600 dark:text-gray-400">
                        {tx('Check-in Time')}
                      </label>
                      <div className="checkin-time-picker relative">
                        <div
                          className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-gray-300 px-3 py-2 text-sm hover:border-gray-400 dark:border-gray-600 dark:hover:border-gray-500"
                          onClick={() => {
                            setShowCheckInTimePicker(!showCheckInTimePicker);
                            setShowCheckOutTimePicker(false);
                          }}
                        >
                          <div className="flex items-center">
                            <img
                              src={getAssetPath('/svg/timeicon.svg')}
                              alt="clock icon"
                              className="mr-2 h-4 w-4 dark:invert"
                            />
                            <span className="text-gray-700 dark:text-gray-300">
                              {scanTimeIn ? scanTimeIn : 'Select time'}
                            </span>
                          </div>
                        </div>
                        <TimePickerWithSeconds
                          value={scanTimeIn}
                          onChange={setScanTimeIn}
                          isOpen={showCheckInTimePicker}
                          onClose={() => setShowCheckInTimePicker(false)}
                        />
                      </div>
                    </div>

                    {/* Check-out Time */}
                    <div>
                      <label className="mb-2 block text-sm font-medium text-gray-600 dark:text-gray-400">
                        {tx('Check-out Time')}
                      </label>
                      <div className="checkout-time-picker relative">
                        <div
                          className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-gray-300 px-3 py-2 text-sm hover:border-gray-400 dark:border-gray-600 dark:hover:border-gray-500"
                          onClick={() => {
                            setShowCheckOutTimePicker(!showCheckOutTimePicker);
                            setShowCheckInTimePicker(false);
                          }}
                        >
                          <div className="flex items-center">
                            <img
                              src={getAssetPath('/svg/timeicon.svg')}
                              alt="clock icon"
                              className="mr-2 h-4 w-4 dark:invert"
                            />
                            <span className="text-gray-700 dark:text-gray-300">
                              {scanTimeOut ? scanTimeOut : 'Select time'}
                            </span>
                          </div>
                        </div>
                        <TimePickerWithSeconds
                          value={scanTimeOut}
                          onChange={setScanTimeOut}
                          isOpen={showCheckOutTimePicker}
                          onClose={() => setShowCheckOutTimePicker(false)}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button
            variant="bordered"
            onPress={onClose}
            isDisabled={isLoading}
            className="h-8 rounded-lg border"
          >
            {tx('Cancel')}
          </Button>
          <Button
            onPress={handleSubmit}
            isLoading={isLoading}
            className="h-8 rounded-lg bg-[#596AF4] text-white"
            isDisabled={isLoadingHourSets}
          >
            {isLoading ? 'Updating...' : 'Update'}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
