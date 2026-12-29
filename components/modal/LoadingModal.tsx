'use client';

import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  Spinner
} from '@nextui-org/react';

/**
 * @deprecated Full-screen blurred overlay without a message. New code shows a skeleton
 * (components/ui/skeletons) or <Spinner />, and errors with <ErrorState />. Kept for
 * ProtectedRoute until its owner moves off it. Same props as before.
 */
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
