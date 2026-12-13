'use client';
import { tx } from '@/lib/i18n/tableKm';
import { deleteMyLeave } from '@/features/leave/api/leave';
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter
} from '@nextui-org/react';
import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

const DeleteLeave = ({
  isOpen,
  setIsOpen,
  param
}: {
  isOpen: boolean;
  setIsOpen: any;
  param: any;
}) => {
  const closeModal = () => setIsOpen(false);
  const [leaveDetailList, setleaveDetailList] = useState<any>({});

  const handleDelete = () => {
    try {
      alert(param);
      //const response = await deleteMyLeave(param);
      ///console.log('response', response?.status);

      //return response;
    } catch (error) {
      toast.error('An error occurred while deleting leave');
      return error;
    }
  };

  useEffect(() => {
    handleDelete();
  });

  if (!leaveDetailList) return <></>;

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={closeModal}
      isDismissable={false}
      isKeyboardDismissDisabled={true}
      style={{ width: '500px' }}
    >
      <ModalContent>
        {(closeModal) => (
          <>
            <ModalBody className="flex flex-col items-center justify-center py-6 text-center">
              <p className="text-lg font-semibold">
                {tx('Are you sure you want to delete this?')}
              </p>
            </ModalBody>
            <ModalFooter className="flex justify-end gap-4 p-4">
              <Button color="danger" variant="light" onPress={closeModal}>
                {tx('Cancel')}
              </Button>
              <Button color="danger" onClick={handleDelete}>
                {tx('Delete')}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
};

export default DeleteLeave;
