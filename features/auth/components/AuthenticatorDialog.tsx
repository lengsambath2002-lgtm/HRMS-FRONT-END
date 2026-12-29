'use client';
import React, { useEffect, useState } from 'react';
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import CodeInput from '@/features/auth/components/CodeInput';
import { errorMessage } from '@/features/employees/api/management';
import {
  disableAuthenticator,
  enableAuthenticator,
  getAuthenticator,
  setupAuthenticator
} from '@/features/auth/api/authenticator';

type Step = 'loading' | 'off' | 'scan' | 'on';

/**
 * Platform admins: turn the authenticator app (two-factor sign-in) on or off. On: after the password or
 * Google, sign-in asks for the app's code; the emailed code stays available if the phone is lost.
 */
export default function AuthenticatorDialog({
  isOpen,
  onClose
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [step, setStep] = useState<Step>('loading');
  const [setup, setSetup] = useState<{
    secret: string;
    otpauthUri: string;
  } | null>(null);
  const [code, setCode] = useState('');
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setStep('loading');
    setSetup(null);
    setCode('');
    setTried(false);
    getAuthenticator()
      .then((r) => setStep(r.data.payload?.enabled ? 'on' : 'off'))
      .catch((e) => {
        toast.error(errorMessage(e));
        onClose();
      });
  }, [isOpen, onClose]);

  const startSetup = async () => {
    setBusy(true);
    try {
      const r = await setupAuthenticator();
      setSetup(r.data.payload);
      setCode('');
      setTried(false);
      setStep('scan');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const codeOk = /^\d{6}$/.test(code.replace(/\s/g, ''));

  const submit = async () => {
    setTried(true);
    if (!codeOk) return;
    setBusy(true);
    try {
      const c = code.replace(/\s/g, '');
      if (step === 'scan') {
        await enableAuthenticator(c);
        toast.success(t('twofa.turnedOn'));
        setStep('on');
      } else {
        await disableAuthenticator(c);
        toast.success(t('twofa.turnedOff'));
        setStep('off');
      }
      setCode('');
      setTried(false);
      setSetup(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  // Enter submits (the key event bubbles up from the code field)
  const codeInput = (
    <div onKeyDown={(e) => e.key === 'Enter' && submit()}>
      <CodeInput
        label={t('twofa.codeLabel')}
        value={code}
        onChange={setCode}
        errorMessage={tried && !codeOk ? t('twofa.codeNeeded') : undefined}
      />
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(o) => !o && onClose()}
      size="md"
      placement="auto"
      scrollBehavior="inside"
      classNames={{
        closeButton:
          'top-3 right-3 h-10 w-10 flex items-center justify-center rounded-lg text-secondary-fg hover:bg-gray-100 dark:hover:bg-white/5 data-[focus-visible=true]:ring-2 data-[focus-visible=true]:ring-ring',
        header: 'pr-14 text-lg font-semibold text-foreground',
        footer: 'flex-wrap'
      }}
    >
      <ModalContent>
        <ModalHeader>{t('twofa.title')}</ModalHeader>
        <ModalBody className="gap-4">
          {step === 'loading' && (
            <p
              role="status"
              className="py-6 text-center text-sm text-muted-foreground"
            >
              {t('common.loading')}
            </p>
          )}
          {step === 'off' && (
            <p className="text-sm text-secondary-fg">{t('twofa.offHelp')}</p>
          )}
          {step === 'on' && (
            <>
              <p className="rounded-lg bg-success-soft px-3 py-2 text-sm font-medium text-success-text">
                {t('twofa.isOn')}
              </p>
              <p className="text-sm text-secondary-fg">{t('twofa.onHelp')}</p>
              {codeInput}
            </>
          )}
          {step === 'scan' && setup && (
            <>
              <p className="text-sm text-secondary-fg">{t('twofa.scanHelp')}</p>
              <div className="flex justify-center rounded-2xl border border-border bg-white p-4">
                <QRCodeSVG
                  value={setup.otpauthUri}
                  size={180}
                  aria-label={t('twofa.qr')}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                {t('twofa.manual')}
              </p>
              <code className="select-all break-all rounded-lg bg-neutral-soft px-3 py-2 text-center font-mono text-sm tracking-wider text-neutral-text">
                {setup.secret.replace(/(.{4})/g, '$1 ').trim()}
              </code>
              {codeInput}
            </>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('twofa.close')}
          </Button>
          {step === 'off' && (
            <Button color="primary" isLoading={busy} onPress={startSetup}>
              {t('twofa.setUp')}
            </Button>
          )}
          {step === 'scan' && (
            <Button color="primary" isLoading={busy} onPress={submit}>
              {t('twofa.turnOn')}
            </Button>
          )}
          {step === 'on' && (
            <>
              <Button variant="flat" isDisabled={busy} onPress={startSetup}>
                {t('twofa.newPhone')}
              </Button>
              <Button color="danger" isLoading={busy} onPress={submit}>
                {t('twofa.turnOff')}
              </Button>
            </>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
