'use client';
/**
 * AccountOtpDialog: asks for the e-mailed one-time code (change password, delete account).
 * Split out of components/layout/header.tsx; the header keeps all the logic and passes it in.
 *
 * How to use:
 *   <AccountOtpDialog isOpen={open} onOpenChange={setOpen} title={t('ui.acct.otpTitle')}
 *     code={code} onCodeChange={onCode} onResend={resend} resending={busy} />
 *
 * One OtpInput field (autocomplete one-time-code) instead of six boxes; a real "Resend code"
 * button; a visible close button. The parent verifies the code when it is complete.
 */
import React from 'react';
import { Modal, ModalBody, ModalContent, ModalHeader } from '@nextui-org/react';
import AppLogo from '@/components/brand/AppLogo';
import { OtpInput } from '@/components/ui/otp-input';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/LanguageProvider';

export default function AccountOtpDialog({
  isOpen,
  onOpenChange,
  title,
  code,
  onCodeChange,
  onResend,
  resending,
  busy
}: {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  code: string;
  onCodeChange: (code: string) => void;
  onResend: () => void;
  resending?: boolean;
  /** the code is being checked: the field is read-only meanwhile */
  busy?: boolean;
}) {
  const { t } = useI18n();
  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      placement="auto"
      scrollBehavior="inside"
      size="md"
      classNames={{ base: 'rounded-2xl', header: 'text-lg font-semibold' }}
    >
      <ModalContent>
        {() => (
          <>
            <ModalHeader className="flex flex-col items-center gap-3 pt-6 text-center">
              <AppLogo size={56} />
              <span>{title}</span>
            </ModalHeader>
            <ModalBody className="pb-6">
              <OtpInput
                value={code}
                onChange={onCodeChange}
                autoFocus
                isDisabled={busy}
              />
              <p className="flex flex-wrap items-center justify-center gap-1 text-sm text-secondary-fg">
                {t('ui.acct.notReceived')}
                <Button
                  type="button"
                  variant="link"
                  onClick={onResend}
                  loading={resending}
                >
                  {resending ? t('ui.acct.sending') : t('ui.acct.resend')}
                </Button>
              </p>
            </ModalBody>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
