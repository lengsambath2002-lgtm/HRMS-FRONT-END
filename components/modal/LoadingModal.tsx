'use client';

import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  Spinner
} from '@nextui-org/react';

const LoadingModal = ({ isOpen, onClose }: { isOpen: any; onClose: any }) => {
  return (
    <>
      <Modal
        className="bg-transparent shadow-none"
        backdrop="blur"
        size="full"
        hideCloseButton={true}
        aria-labelledby="loading-modal"
        isDismissable={true}
        isOpen={isOpen}
        onOpenChange={onClose}
      >
        <ModalContent>
          <ModalBody>
            <div className="flex h-full items-center justify-center">
              <Spinner size="lg" color="secondary" />
            </div>
            <Button className="hidden" onClick={onClose}>
              Close
            </Button>
          </ModalBody>
        </ModalContent>
      </Modal>
    </>
  );
};

export default LoadingModal;
