'use client';
import React, { useEffect, useState } from 'react';
import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import { QRCodeSVG } from 'qrcode.react';
import toast from 'react-hot-toast';
import { useI18n } from '@/lib/i18n/LanguageProvider';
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

  const codeInput = (
    <Input
      label={t('twofa.codeLabel')}
      placeholder="123456"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={7}
      value={code}
      onValueChange={setCode}
      isInvalid={tried && !codeOk}
      errorMessage={tried && !codeOk ? t('twofa.codeNeeded') : undefined}
      onKeyDown={(e) => e.key === 'Enter' && submit()}
    />
  );

  return (
    <Modal isOpen={isOpen} onOpenChange={(o) => !o && onClose()} size="md">
      <ModalContent>
        <ModalHeader>{t('twofa.title')}</ModalHeader>
        <ModalBody>
          {step === 'loading' && (
            <p className="py-6 text-center text-sm text-gray-500">
              {t('common.loading')}
            </p>
          )}
          {step === 'off' && (
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {t('twofa.offHelp')}
            </p>
          )}
          {step === 'on' && (
            <>
              <p className="text-sm font-medium text-green-700 dark:text-green-400">
                {t('twofa.isOn')}
              </p>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                {t('twofa.onHelp')}
              </p>
              {codeInput}
            </>
          )}
          {step === 'scan' && setup && (
            <>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                {t('twofa.scanHelp')}
              </p>
              <div className="flex justify-center rounded-xl border border-gray-200 bg-white p-4">
                <QRCodeSVG
                  value={setup.otpauthUri}
                  size={180}
                  aria-label={t('twofa.qr')}
                />
              </div>
              <p className="text-xs text-gray-500">{t('twofa.manual')}</p>
              <code className="select-all break-all rounded-lg bg-gray-100 px-3 py-2 text-center font-mono text-sm tracking-wider dark:bg-white/10">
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
