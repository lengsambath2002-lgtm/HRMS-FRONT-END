'use client';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter
} from '@nextui-org/react';
import React, { useState } from 'react';
import { updateAnnualLeaveBalanceMultiple } from '@/features/leave/api/leaveManage';
import { showToast } from '@/features/leave/api/leaveManage';
import { listUserMoreDetail } from '@/features/employees/api/userManage';
import { Add, Minus } from 'iconsax-react';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { useI18n } from '@/lib/i18n/LanguageProvider';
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
  const { t } = useI18n();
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
      showToast(t('empxSum.alInvalid'));
      return;
    }

    setIsLoading(true);
    try {
      let loginIds: string[] = [];
      // Handle single user
      if (user) {
        const loginId = user?.id?.loginId;
        if (!loginId) {
          showToast(t('empxSum.alNoUserId'));
          return;
        }
        loginIds = [loginId];
      }
      // Handle multiple users
      else if (users && users.length > 0) {
        loginIds = users.map((u) => u?.id?.loginId).filter(Boolean);
        if (loginIds.length === 0) {
          showToast(t('empxSum.alNoValidIds'));
          return;
        }
      } else {
        showToast(t('empxSum.alNoUsers'));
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
        showToast(t('empxSum.alFailed'));
      }
    } catch (error: any) {
      showToast(error?.message);
    } finally {
      setIsLoading(false);
    }
  };
  const names = user
    ? user?.id?.loginId || t('empxSum.alThisUser')
    : users?.map((u) => u?.id?.loginId).join(', ') || '0';
  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      size="md"
      placement="auto"
      scrollBehavior="inside"
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="flex flex-col gap-1">
              <h3 className="text-lg font-semibold text-foreground">
                {t('empxSum.alTitle')}
              </h3>
              <p className="break-words text-sm font-normal text-muted-foreground">
                {t('empxSum.alFor', { names })}
              </p>
            </ModalHeader>
            <ModalBody>
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-canvas p-4 sm:p-5">
                <div className="flex min-w-0 flex-col">
                  <span
                    id="annual-leave-label"
                    className="text-base font-semibold text-foreground"
                  >
                    {t('empxSum.alLabel')}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t('empxSum.alDays')}
                  </span>
                </div>

                <div
                  className="flex items-center gap-2"
                  role="group"
                  aria-labelledby="annual-leave-label"
                >
                  <IconButton
                    variant="secondary"
                    label={t('empxSum.alDecrease')}
                    icon={<Minus size={18} color="currentColor" />}
                    onClick={handleDecrease}
                    disabled={annualLeaveDays <= 0 || isLoading}
                    className="rounded-full"
                  />
                  <div className="w-12 text-center" aria-live="polite">
                    {isLoadingBalance ? (
                      <Skeleton className="mx-auto h-6 w-8" />
                    ) : (
                      <span className="text-2xl font-bold tabular-nums text-foreground">
                        {annualLeaveDays}
                      </span>
                    )}
                  </div>
                  <IconButton
                    variant="secondary"
                    label={t('empxSum.alIncrease')}
                    icon={<Add size={18} color="currentColor" />}
                    onClick={handleIncrease}
                    disabled={isLoading}
                    className="rounded-full"
                  />
                </div>
              </div>
            </ModalBody>
            <ModalFooter>
              <Button
                variant="secondary"
                onClick={onClose}
                disabled={isLoading}
              >
                {t('common.cancel')}
              </Button>
              <Button
                onClick={handleSubmit}
                loading={isLoading}
                disabled={annualLeaveDays <= 0}
              >
                {t('common.save')}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};
