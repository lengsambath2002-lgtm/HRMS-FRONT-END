'use client';
import { tx } from '@/lib/i18n/tableKm';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button
} from '@nextui-org/react';
import React, { useState, useEffect } from 'react';
import { updateLeaveBalance } from '@/features/leave/api/leaveBalances';
import { leavesTypes } from '@/features/leave/api/leave';
import toast from 'react-hot-toast';
import { Minus, Plus } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';

interface LeaveBalance {
  leave_type_id: string;
  entitle: number;
  taken: number;
  available: number;
}

interface UpdateLeaveBalanceModalProps {
  isOpen: boolean;
  setIsOpen: (value: boolean) => void;
  selectedLeaveBalanceItem: any | null;
  initialLeaveType?: string;
  initialEntitleValue?: number;
  setIsReload?: (value: boolean) => void;
  refreshData?: () => void;
}

export const UpdateLeaveBalanceModal = ({
  isOpen,
  setIsOpen,
  selectedLeaveBalanceItem,
  initialLeaveType,
  initialEntitleValue,
  setIsReload,
  refreshData
}: UpdateLeaveBalanceModalProps) => {
  const [leaveBalances, setLeaveBalances] = useState<Record<string, number>>(
    {}
  );
  const [isUpdatingLeaveBalance, setIsUpdatingLeaveBalance] = useState(false);
  const [availableLeaveTypes, setAvailableLeaveTypes] = useState<any[]>([]);
  const [isLoadingLeaveTypes, setIsLoadingLeaveTypes] = useState(false);

  // Fetch leave types
  useEffect(() => {
    const fetchLeaveTypes = async () => {
      setIsLoadingLeaveTypes(true);
      try {
        const response = await leavesTypes();
        const leaveTypes = response?.data?.payload || [];
        setAvailableLeaveTypes(leaveTypes);
      } catch (error) {
        console.error('Error fetching leave types:', error);
        toast.error('Failed to load leave types');
      } finally {
        setIsLoadingLeaveTypes(false);
      }
    };

    if (isOpen) {
      fetchLeaveTypes();
    }
  }, [isOpen]);

  // Initialize leave balances from selectedLeaveBalanceItem
  useEffect(() => {
    if (isOpen && selectedLeaveBalanceItem?.leaveBalanceSummary) {
      const balances: Record<string, number> = {};
      selectedLeaveBalanceItem.leaveBalanceSummary.forEach(
        (balance: LeaveBalance) => {
          balances[balance.leave_type_id] = balance.entitle;
        }
      );
      setLeaveBalances(balances);
    } else if (isOpen) {
      // Initialize with default values if no balance summary
      setLeaveBalances({});
    }
  }, [isOpen, selectedLeaveBalanceItem]);

  // Reset state when modal closes
  const handleClose = () => {
    setIsOpen(false);
    setLeaveBalances({});
  };

  // Handle increase/decrease for a specific leave type
  const handleDecrease = (leaveTypeId: string) => {
    setLeaveBalances((prev) => {
      const currentValue = prev[leaveTypeId] || 0;
      if (currentValue > 0) {
        return { ...prev, [leaveTypeId]: currentValue - 1 };
      }
      return prev;
    });
  };

  const handleIncrease = (leaveTypeId: string) => {
    setLeaveBalances((prev) => {
      const currentValue = prev[leaveTypeId] || 0;
      // Apply max limit for annual leave
      if (leaveTypeId === 'ANNUAL_LEAVE' && currentValue >= 20) {
        return prev;
      } else if (
        (leaveTypeId === 'SICK_LEAVE' || leaveTypeId === 'SPECIAL_LEAVE') &&
        currentValue >= 7
      ) {
        return prev;
      } else if (leaveTypeId === 'MATERNITY_LEAVE' && currentValue >= 90) {
        return prev;
      } else {
        return { ...prev, [leaveTypeId]: currentValue + 1 };
      }
    });
  };

  const handleInputChange = (leaveTypeId: string, value: string) => {
    // Remove all non-numeric characters
    const cleanedValue = value.replace(/[^0-9]/g, '');

    // If empty after cleaning, set to 0
    if (cleanedValue === '') {
      setLeaveBalances((prev) => ({
        ...prev,
        [leaveTypeId]: 0
      }));
      return;
    }

    // Convert to number
    const numValue = Number(cleanedValue);

    // Validate it's a valid positive number
    if (isNaN(numValue) || numValue < 0) {
      // If invalid, set to 0
      setLeaveBalances((prev) => ({
        ...prev,
        [leaveTypeId]: 0
      }));
      return;
    }

    // Check max limits and enforce them
    let finalValue = numValue;
    if (leaveTypeId === 'ANNUAL_LEAVE' && numValue > 20) {
      toast.error('Maximum allowed is 20');
      finalValue = 20;
    } else if (
      (leaveTypeId === 'SICK_LEAVE' || leaveTypeId === 'SPECIAL_LEAVE') &&
      numValue > 7
    ) {
      toast.error('Maximum allowed is 7');
      finalValue = 7;
    } else if (leaveTypeId === 'MATERNITY_LEAVE' && numValue > 90) {
      toast.error('Maximum allowed is 90');
      finalValue = 90;
    }

    // Update with valid numeric value
    setLeaveBalances((prev) => ({
      ...prev,
      [leaveTypeId]: finalValue
    }));
  };

  // Handle manual update of leave balance
  const handleUpdateLeaveBalance = async () => {
    if (!selectedLeaveBalanceItem) {
      toast.error('Invalid selection');
      return;
    }

    // Check if there are any changes
    const hasChanges = Object.keys(leaveBalances).some((key) => {
      const currentBalance =
        selectedLeaveBalanceItem?.leaveBalanceSummary?.find(
          (b: LeaveBalance) => b.leave_type_id === key
        );
      return currentBalance?.entitle !== leaveBalances[key];
    });

    if (!hasChanges) {
      handleClose();
      return;
    }

    setIsUpdatingLeaveBalance(true);
    try {
      // Extract user ID
      const userId = selectedLeaveBalanceItem?.uid;

      if (!userId) {
        toast.error('User ID not found');
        setIsUpdatingLeaveBalance(false);
        return;
      }

      // Prepare leaveTypeBalances object with all updated values
      const leaveTypeBalances: Record<string, number> = {};
      const invalidFields: string[] = [];

      Object.keys(leaveBalances).forEach((key) => {
        const currentBalance =
          selectedLeaveBalanceItem?.leaveBalanceSummary?.find(
            (b: LeaveBalance) => b.leave_type_id === key
          );
        const newValue = leaveBalances[key];

        // Validate: must be a valid positive number
        if (typeof newValue !== 'number' || isNaN(newValue) || newValue < 0) {
          invalidFields.push(key);
          return;
        }

        // Only include changed values
        if (currentBalance?.entitle !== newValue) {
          leaveTypeBalances[key] = newValue;
        }
      });

      // Check for invalid values before proceeding
      if (invalidFields.length > 0) {
        toast.error(
          'Please enter valid positive numbers for all leave balances'
        );
        setIsUpdatingLeaveBalance(false);
        return;
      }

      if (Object.keys(leaveTypeBalances).length === 0) {
        toast.error('No changes to update');
        setIsUpdatingLeaveBalance(false);
        return;
      }

      // Call the update API
      const response = await updateLeaveBalance(
        Number(userId),
        leaveTypeBalances
      );

      if (response) {
        toast.success('Leave balance updated successfully');

        // Refresh data immediately
        if (refreshData) {
          refreshData();
        }
        if (setIsReload) {
          setIsReload(true);
        }

        handleClose();
      }
    } catch (error: any) {
      const errorMessage =
        error?.response?.data?.message ||
        error?.message ||
        'Failed to update leave balance';
      toast.error(errorMessage);
    } finally {
      setIsUpdatingLeaveBalance(false);
    }
  };

  // Get display name for leave type
  const getLeaveTypeName = (leaveTypeId: string): string => {
    const leaveType = availableLeaveTypes.find(
      (lt) =>
        lt.leaveTypeId === leaveTypeId ||
        lt.id === leaveTypeId ||
        lt === leaveTypeId
    );

    if (leaveType?.name) return leaveType.name;
    if (leaveType?.leaveTypeName) return leaveType.leaveTypeName;

    // Fallback to formatted ID
    return leaveTypeId
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\b\w/g, (l: string) => l.toUpperCase());
  };

  // Get all leave types to display (from API or fallback)
  const getLeaveTypesToDisplay = (): string[] => {
    if (availableLeaveTypes.length > 0) {
      return availableLeaveTypes.map((lt) => lt.leaveTypeId || lt.id || lt);
    }
    // Fallback to common leave types
    return [
      'SICK_LEAVE',
      'SPECIAL_LEAVE',
      'WORK_RELATED_LEAVE',
      'ANNUAL_LEAVE',
      'MATERNITY_LEAVE'
    ];
  };

  const leaveTypesToDisplay = getLeaveTypesToDisplay();

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        if (!open) {
          handleClose();
        }
      }}
      size="md"
      classNames={{
        base: 'max-w-md'
      }}
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="flex flex-col gap-1">
              <h3 className="text-lg font-semibold">
                {tx('Update Leave Balance')}
              </h3>
              <p className="text-sm font-normal text-gray-500">
                {selectedLeaveBalanceItem?.firstName}{' '}
                {selectedLeaveBalanceItem?.lastName}
              </p>
            </ModalHeader>
            <ModalBody>
              <div className="flex flex-col gap-4">
                {isLoadingLeaveTypes ? (
                  // one row per leave type: name, then the - / number / + control
                  <Loading className="flex flex-col gap-4">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between rounded-lg bg-gray-50 p-4 dark:bg-gray-800"
                      >
                        <Skeleton className="h-4 w-28" />
                        <Skeleton className="h-7 w-28" />
                      </div>
                    ))}
                  </Loading>
                ) : (
                  leaveTypesToDisplay.map((leaveTypeId) => {
                    const leaveTypeName = getLeaveTypeName(leaveTypeId);
                    const currentValue = leaveBalances[leaveTypeId] || 0;
                    const isAnnualLeave = leaveTypeId === 'ANNUAL_LEAVE';
                    const isSickLeave = leaveTypeId === 'SICK_LEAVE';
                    const isSpecialLeave = leaveTypeId === 'SPECIAL_LEAVE';
                    const isMaternityLeave = leaveTypeId === 'MATERNITY_LEAVE';
                    const maxValue = isAnnualLeave
                      ? 20
                      : isSickLeave
                      ? 7
                      : isSpecialLeave
                      ? 7
                      : isMaternityLeave
                      ? 90
                      : 0;

                    return (
                      <div
                        key={leaveTypeId}
                        className="flex items-center justify-between rounded-lg bg-gray-50 p-4 dark:bg-gray-800"
                      >
                        {/* Left side - Label */}
                        <div className="flex flex-col">
                          <span className="text-base text-sm font-medium text-gray-900 dark:text-gray-100">
                            {leaveTypeName}
                          </span>
                        </div>

                        {/* Right side - Quantity Selector */}
                        <div className="flex items-center space-x-2">
                          {/* Decrease Button */}
                          <button
                            onClick={() => handleDecrease(leaveTypeId)}
                            disabled={
                              currentValue <= 0 || isUpdatingLeaveBalance
                            }
                            className="flex h-6 w-6 items-center justify-center rounded-full border border-red-300 bg-red-50 text-sm text-red-600 transition-colors hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-red-700 dark:bg-red-900/20 dark:text-red-400"
                          >
                            <Minus className="h-3 w-3" />
                          </button>

                          {/* Number Display/Input */}
                          <input
                            type="text"
                            inputMode="numeric"
                            value={leaveBalances[leaveTypeId] ?? ''}
                            onChange={(e) =>
                              handleInputChange(leaveTypeId, e.target.value)
                            }
                            className="w-16 rounded border border-gray-300 bg-white px-2 py-1 text-center text-sm font-medium"
                          />
                          {/* Increase Button */}
                          <button
                            onClick={() => handleIncrease(leaveTypeId)}
                            disabled={
                              (isAnnualLeave && currentValue >= 20) ||
                              (isSickLeave && currentValue >= 7) ||
                              (isSpecialLeave && currentValue >= 7) ||
                              (isMaternityLeave && currentValue >= 90) ||
                              isUpdatingLeaveBalance
                            }
                            className="flex h-6 w-6 items-center justify-center rounded-full border border-green-300 bg-green-50 text-sm text-green-600 transition-colors hover:bg-green-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-green-700 dark:bg-green-900/20 dark:text-green-400"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </ModalBody>
            <ModalFooter>
              <Button
                size="sm"
                variant="light"
                onPress={onClose}
                isDisabled={isUpdatingLeaveBalance}
              >
                {tx('Cancel')}
              </Button>
              <Button
                size="sm"
                color="primary"
                onPress={handleUpdateLeaveBalance}
                isLoading={isUpdatingLeaveBalance}
                className="bg-[#4771ff] text-white"
              >
                {isUpdatingLeaveBalance ? 'Updating...' : 'Update'}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};
