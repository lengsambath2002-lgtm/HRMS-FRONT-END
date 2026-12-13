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
import React, { useState } from 'react';
import { updateAnnualLeaveBalanceMultiple } from '@/features/leave/api/leaveManage';
import { showToast } from '@/features/leave/api/leaveManage';
import { listUserMoreDetail } from '@/features/employees/api/userManage';
import { Loader2, Minus, Plus } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import toast from 'react-hot-toast';

interface SetAnnualLeaveModalProps {
  isOpen: boolean;
  setIsOpen: (value: boolean) => void;
  user?: any; // Single user (for individual action)
  users?: any[]; // Multiple users (for bulk action)
  setIsReload: (value: boolean) => void;
}
export const SetAnnualLeaveModal = ({
  isOpen,
  setIsOpen,
  user,
  users,
  setIsReload
}: SetAnnualLeaveModalProps) => {
  const [annualLeaveDays, setAnnualLeaveDays] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [currentBalance, setCurrentBalance] = useState<number | null>(null);
  const [isLoadingBalance, setIsLoadingBalance] = useState(false);
  const handleClose = () => {
    setIsOpen(false);
    setAnnualLeaveDays(0);
  };

  // Fetch current balance when modal opens
  const fetchCurrentBalance = async () => {
    if (!user && (!users || users.length === 0)) return;

    setIsLoadingBalance(true);
    try {
      // For single user or multiple users (we'll get the first user's balance)
      const targetUser = user || (users && users[0]);
      if (targetUser?.id?.id) {
        const response = await listUserMoreDetail(targetUser.id.id);
        if (
          response?.data?.payload?.leaveType?.annual_leave_available !==
          undefined
        ) {
          setCurrentBalance(
            response.data.payload.leaveType.annual_leave_available
          );
        }
      }
    } catch (error) {
      console.error('Error fetching current balance:', error);
    } finally {
      setIsLoadingBalance(false);
    }
  };

  // Reset state when modal opens/closes or when switching between single/multiple modes
  React.useEffect(() => {
    if (isOpen) {
      setAnnualLeaveDays(0);
      setCurrentBalance(null);
      fetchCurrentBalance();
    }
  }, [isOpen, user, users]);

  // Update annualLeaveDays when currentBalance is fetched
  React.useEffect(() => {
    if (currentBalance !== null) {
      setAnnualLeaveDays(currentBalance);
    }
  }, [currentBalance]);

  const handleDecrease = () => {
    if (annualLeaveDays > 0) {
      setAnnualLeaveDays(annualLeaveDays - 1);
    }
  };

  const handleIncrease = () => {
    setAnnualLeaveDays(annualLeaveDays + 1);
  };

  const handleSubmit = async () => {
    if (annualLeaveDays <= 0) {
      showToast('Please set a valid number of annual leave days');
      return;
    }

    setIsLoading(true);
    try {
      let loginIds: string[] = [];
      // Handle single user
      if (user) {
        const loginId = user?.id?.loginId;
        if (!loginId) {
          showToast('User ID not found');
          return;
        }
        loginIds = [loginId];
      }
      // Handle multiple users
      else if (users && users.length > 0) {
        loginIds = users.map((u) => u?.id?.loginId).filter(Boolean);
        if (loginIds.length === 0) {
          showToast('No valid user IDs found');
          return;
        }
      } else {
        showToast('No users selected');
        return;
      }

      // Make a single API call with all login_ids
      const response = await updateAnnualLeaveBalanceMultiple({
        login_id: loginIds,
        annual_leave_balance: annualLeaveDays
      });
      if (response) {
        toast.success(response?.data?.message);
        setIsReload(true);
        handleClose();
      } else {
        showToast('Failed to update annual leave');
      }
    } catch (error: any) {
      showToast(error?.message);
    } finally {
      setIsLoading(false);
    }
  };
  return (
    <Modal isOpen={isOpen} onClose={handleClose} size="md">
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="flex flex-col gap-1">
              <h3 className="text-lg font-semibold">
                {tx('Set Annual Leave')}
              </h3>
              <p className="text-sm text-gray-500">
                {user
                  ? `Set annual leave days for ${
                      user?.id.loginId || 'this user'
                    }`
                  : `Set annual leave days for ${
                      users?.map((u) => u?.id.loginId).join(', ') || 0
                    }`}
              </p>
            </ModalHeader>
            <ModalBody>
              <div className="flex items-center justify-between rounded-lg bg-gray-50 p-6 dark:border dark:bg-transparent">
                {/* Left side - Label */}
                <div className="flex flex-col">
                  <span className="text-lg font-semibold text-gray-900 dark:text-white">
                    {tx('Annual Leave')}
                  </span>
                  <span className="text-sm text-gray-500">{tx('Days')}</span>
                </div>

                {/* Right side - Quantity Selector */}
                <div className="flex items-center space-x-3">
                  {/* Decrease Button */}
                  <button
                    onClick={handleDecrease}
                    disabled={annualLeaveDays <= 0}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-gray-300 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Minus className="h-4 w-4 text-gray-600" />
                  </button>

                  {/* Number Display */}
                  <div className="w-12 text-center">
                    {/* the current balance is still loading */}
                    {isLoadingBalance ? (
                      <Skeleton className="mx-auto h-6 w-8" />
                    ) : (
                      <span className="text-lg font-medium text-gray-900 dark:text-white">
                        {annualLeaveDays}
                      </span>
                    )}
                  </div>

                  {/* Increase Button */}
                  <button
                    onClick={handleIncrease}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-gray-300 transition-colors hover:bg-gray-100"
                  >
                    <Plus className="h-4 w-4 text-gray-600" />
                  </button>
                </div>
              </div>
            </ModalBody>
            <ModalFooter>
              <Button
                variant="bordered"
                onPress={onClose}
                className="h-8 rounded-lg border"
                disabled={isLoading}
              >
                {tx('Cancel')}
              </Button>
              <Button
                color="primary"
                className="h-8 rounded-lg bg-[#596AF4] text-white"
                onPress={handleSubmit}
                // isLoading={isLoading}
                disabled={annualLeaveDays <= 0}
              >
                {isLoading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  'Save'
                )}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};
