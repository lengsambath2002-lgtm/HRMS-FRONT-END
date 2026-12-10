'use client';
import { tx } from '@/lib/i18n/tableKm';

import React from 'react';
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Button
} from '@nextui-org/react';

interface PendingApproveRejectAction {
  type: 'leavems' | 'otms';
  action: 'ACCEPTED' | 'REJECTED';
  user?: any;
  isBulk?: boolean;
}

interface ConfirmApproveRejectModalProps {
  isOpen: boolean;
  onClose: () => void;
  pendingAction: PendingApproveRejectAction | null;
  selectedKeysCount: number;
  isLoading: boolean;
  approveLoading: boolean;
  rejectLoading: boolean;
  onConfirm: () => void;
}

export const ConfirmApproveRejectModal: React.FC<
  ConfirmApproveRejectModalProps
> = ({
  isOpen,
  onClose,
  pendingAction,
  selectedKeysCount,
  isLoading,
  approveLoading,
  rejectLoading,
  onConfirm
}) => {
  if (!pendingAction) return null;

  const canClose = !isLoading && !approveLoading && !rejectLoading;
  const isConfirmLoading =
    (pendingAction.action === 'ACCEPTED' && approveLoading) ||
    (pendingAction.action === 'REJECTED' && rejectLoading) ||
    (!pendingAction.isBulk && isLoading);

  const CustomSpinner = () => (
    <div
      className="h-5 w-5 animate-spin rounded-full border-b-2 border-blue-600"
      aria-hidden
    />
  );

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={() => {
        if (canClose) {
          onClose();
        }
      }}
      style={{ width: '500px' }}
      isDismissable={canClose}
      hideCloseButton={!canClose}
    >
      <ModalContent>
        <>
          <ModalHeader className="flex flex-col gap-1">
            {pendingAction.action === 'ACCEPTED'
              ? 'Approve Request?'
              : 'Reject Request?'}
          </ModalHeader>
          <ModalBody className="py-0">
            <p className="text-sm text-default-600">
              {pendingAction.isBulk ? (
                <>
                  Are you sure you want to{' '}
                  {pendingAction.action === 'ACCEPTED' ? 'approve' : 'reject'}{' '}
                  {selectedKeysCount} selected{' '}
                  {pendingAction.type === 'leavems' ? 'leave' : 'overtime'}{' '}
                  request(s)?
                </>
              ) : (
                <>
                  Are you sure you want to{' '}
                  {pendingAction.action === 'ACCEPTED' ? 'approve' : 'reject'}{' '}
                  this {pendingAction.type === 'leavems' ? 'leave' : 'overtime'}{' '}
                  request
                  {pendingAction.user
                    ? ` for ${
                        pendingAction.user?.id?.fullName ||
                        pendingAction.user?.id?.name ||
                        'the user'
                      }`
                    : ''}
                  ?
                </>
              )}
            </p>
          </ModalBody>
          <ModalFooter>
            <div className="flex justify-end gap-2" style={{ width: '200px' }}>
              <Button
                size="sm"
                onPress={() => {
                  if (canClose) {
                    onClose();
                  }
                }}
                className="h-8 rounded-lg border border-gray-300 px-4 py-2 hover:bg-gray-200"
                isDisabled={!canClose}
              >
                {tx('Cancel')}
              </Button>
              <Button
                size="sm"
                color={
                  pendingAction.action === 'ACCEPTED' ? 'success' : 'danger'
                }
                className={
                  pendingAction.action === 'ACCEPTED'
                    ? 'h-8 bg-[#596AF4] text-white hover:bg-blue-700'
                    : 'h-8 bg-red-600 text-white hover:bg-red-700'
                }
                onPress={onConfirm}
                isDisabled={!canClose}
              >
                {isConfirmLoading ? (
                  <CustomSpinner />
                ) : pendingAction.action === 'ACCEPTED' ? (
                  'Approve'
                ) : (
                  'Reject'
                )}
              </Button>
            </div>
          </ModalFooter>
        </>
      </ModalContent>
    </Modal>
  );
};
