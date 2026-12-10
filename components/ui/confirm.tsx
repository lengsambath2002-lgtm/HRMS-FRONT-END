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
import { Danger } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';

type Request = {
  message: string;
  title?: string;
  confirmLabel?: string;
  /** red button for deletes and other actions that cannot be undone (default: true) */
  danger?: boolean;
  resolve: (ok: boolean) => void;
};

let show: ((r: Request) => void) | null = null;

/**
 * A styled replacement for window.confirm: `if (!(await confirmAction('Delete X?'))) return;`.
 * Falls back to the browser dialog if the host is not mounted.
 */
export function confirmAction(
  message: string,
  opts: { title?: string; confirmLabel?: string; danger?: boolean } = {}
): Promise<boolean> {
  if (!show)
    return Promise.resolve(
      typeof window !== 'undefined' && window.confirm(message)
    );
  return new Promise((resolve) => show!({ message, ...opts, resolve }));
}

/** Mounted once in the root layout. */
export function ConfirmHost() {
  const { t } = useI18n();
  const [req, setReq] = useState<Request | null>(null);
  useEffect(() => {
    show = setReq;
    return () => {
      show = null;
    };
  }, []);
  const close = (ok: boolean) => {
    req?.resolve(ok);
    setReq(null);
  };
  const danger = req?.danger !== false;
  return (
    <Modal
      isOpen={!!req}
      onOpenChange={(o) => !o && close(false)}
      size="sm"
      placement="center"
    >
      <ModalContent>
        <ModalHeader className="flex items-center gap-3">
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-full ${
              danger ? 'bg-red-50 text-red-600' : 'bg-indigo-50 text-indigo-600'
            }`}
          >
            <Danger size={18} color="currentColor" variant="Bold" />
          </span>
          <span className="text-base">{req?.title || t('confirm.title')}</span>
        </ModalHeader>
        <ModalBody>
          <p className="text-sm leading-6 text-gray-600 dark:text-gray-300">
            {req?.message}
          </p>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={() => close(false)}>
            {t('confirm.cancel')}
          </Button>
          <Button
            color={danger ? 'danger' : 'primary'}
            className={danger ? '' : 'bg-[#596AF4] text-white'}
            onPress={() => close(true)}
            autoFocus
          >
            {req?.confirmLabel || t('confirm.ok')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
