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

/** Terms & privacy policy shown from the sign-up forms. */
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
      placement="center"
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="flex flex-col gap-1 dark:bg-gray-800 dark:text-white">
              <h3 className="text-xl font-bold text-gray-800">
                {t('termsModal.title')}
              </h3>
            </ModalHeader>
            <ModalBody>
              <div className="space-y-4 text-sm text-gray-700">
                <div>
                  <h4 className="mb-2 font-semibold text-gray-800">
                    {t('termsModal.s1')}
                  </h4>
                  <p>{t('termsModal.p1')}</p>
                </div>

                <div>
                  <h4 className="mb-2 font-semibold text-gray-800">
                    {t('termsModal.s2')}
                  </h4>
                  <p>{t('termsModal.p2')}</p>
                </div>

                <div>
                  <h4 className="mb-2 font-semibold text-gray-800">
                    {t('termsModal.s3')}
                  </h4>
                  <p>{t('termsModal.p3')}</p>
                </div>

                <div>
                  <h4 className="mb-2 font-semibold text-gray-800">
                    {t('termsModal.s4')}
                  </h4>
                  <p>{t('termsModal.p4')}</p>
                </div>

                <div>
                  <h4 className="mb-2 font-semibold text-gray-800">
                    {t('termsModal.s5')}
                  </h4>
                  <p>{t('termsModal.p5')}</p>
                </div>

                <div>
                  <h4 className="mb-2 font-semibold text-gray-800">
                    {t('termsModal.s6')}
                  </h4>
                  <p>{t('termsModal.p6')}</p>
                </div>
              </div>
            </ModalBody>
            <ModalFooter>
              <Button color="primary" onPress={onClose}>
                {t('common.close')}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
