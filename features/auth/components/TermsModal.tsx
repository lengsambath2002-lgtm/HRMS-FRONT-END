'use client';
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import TermsContent from '@/features/auth/components/TermsContent';

/** Terms & privacy policy shown from the sign-up forms (same text as /term_and_conditions). */
export default function TermsModal({
  isOpen,
  onOpenChange
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      size="2xl"
      scrollBehavior="inside"
      placement="auto"
      classNames={{
        closeButton:
          'top-3 right-3 h-10 w-10 flex items-center justify-center rounded-lg text-secondary-fg hover:bg-gray-100 dark:hover:bg-white/5 data-[focus-visible=true]:ring-2 data-[focus-visible=true]:ring-ring',
        header: 'px-4 pt-5 pb-2 pr-14 sm:px-6',
        body: 'px-4 py-4 sm:px-6',
        footer: 'px-4 pb-5 pt-2 sm:px-6'
      }}
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader>
              <h2 className="text-lg font-semibold text-foreground">
                {t('termsModal.title')}
              </h2>
            </ModalHeader>
            <ModalBody>
              <TermsContent />
            </ModalBody>
            <ModalFooter>
              <Button
                color="primary"
                onPress={onClose}
                className="h-10 w-full rounded-lg font-medium sm:w-auto"
              >
                {t('common.close')}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
