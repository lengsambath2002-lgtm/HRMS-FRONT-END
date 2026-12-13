'use client';

import React from 'react';
import { Modal, ModalContent, ModalBody, Button } from '@nextui-org/react';

const ErrorPage = ({ isOpen, onClose }: { isOpen: any; onClose: any }) => {
  return (
    <>
      <Modal
        backdrop="blur"
        size="full"
        hideCloseButton={true}
        className="bg-transparent shadow-none"
        isDismissable={true}
        isOpen={isOpen}
        onOpenChange={onClose}
      >
        <ModalContent>
          <ModalBody className="flex items-center justify-center p-28">
            {/* <div className="flex gap-4">
              <Spinner color="default" labelColor="foreground" />
            </div> */}
            <Button className="hidden" onClick={onClose}>
              Close
            </Button>
          </ModalBody>
        </ModalContent>
      </Modal>
    </>
  );
};

export default ErrorPage;
