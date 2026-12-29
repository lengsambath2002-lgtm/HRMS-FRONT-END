'use client';
import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import { isNextUiModalOpen } from '@/lib/ui/overlay';
import { Danger } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';

type Request = {
  message: string;
  title?: string;
  confirmLabel?: string;
  /** red button for deletes and other actions that cannot be undone (default: true) */
  danger?: boolean;
  resolve: (ok: boolean) => void;
  /** opened on top of a NextUI modal: render as a NextUI modal too (two focus traps loop otherwise) */
  overNextUi?: boolean;
};

let show: ((r: Request) => void) | null = null;

/**
 * A styled replacement for window.confirm: `if (!(await confirmAction('Delete X?'))) return;`.
 * Falls back to the browser dialog if the host is not mounted.
 *
 * How to use: `await confirmAction(t('x.deleteConfirm', { name }), { title, confirmLabel, danger })`.
 * danger (default true) makes the confirm button red; pass `danger: false` for a primary button.
 * It renders a Dialog size="sm" (a bottom sheet on phones) with Cancel and the confirm button.
 */
export function confirmAction(
  message: string,
  opts: { title?: string; confirmLabel?: string; danger?: boolean } = {}
): Promise<boolean> {
  if (!show)
    return Promise.resolve(
      typeof window !== 'undefined' && window.confirm(message)
    );
  return new Promise((resolve) =>
    show!({ message, ...opts, resolve, overNextUi: isNextUiModalOpen() })
  );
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
  const icon = (
    <span
      aria-hidden
      className={cn(
        'flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
        danger
          ? 'bg-danger-soft text-danger-text'
          : 'bg-primary-soft text-primary-text'
      )}
    >
      <Danger size={20} color="currentColor" variant="Bold" />
    </span>
  );
  const buttons = (
    <>
      <Button variant="secondary" onClick={() => close(false)}>
        {t('confirm.cancel')}
      </Button>
      <Button
        variant={danger ? 'danger' : 'primary'}
        onClick={() => close(true)}
        autoFocus
      >
        {req?.confirmLabel || t('confirm.ok')}
      </Button>
    </>
  );

  // On top of a NextUI modal: a NextUI modal with the same look. react-aria then hands focus to
  // the newest window; a Radix dialog here would fight the modal's focus trap.
  if (req?.overNextUi)
    return (
      <Modal
        isOpen
        onOpenChange={(o) => !o && close(false)}
        placement="auto"
        size="sm"
        hideCloseButton
        role="alertdialog"
        classNames={{
          base: 'm-0 sm:m-4 rounded-b-none sm:rounded-2xl bg-background border border-border',
          backdrop: 'bg-black/50'
        }}
      >
        <ModalContent>
          <ModalHeader className="flex items-center gap-3 px-4 pb-0 pt-5 text-lg font-semibold text-foreground sm:px-6">
            {icon}
            {req.title || t('confirm.title')}
          </ModalHeader>
          <ModalBody className="px-4 pb-4 pt-3 text-sm leading-6 text-secondary-fg sm:px-6">
            {req.message}
          </ModalBody>
          <ModalFooter className="flex flex-col-reverse gap-2 border-t border-border px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6 sm:pb-3">
            {buttons}
          </ModalFooter>
        </ModalContent>
      </Modal>
    );

  return (
    // a Radix dialog like the app's other windows, so it also works on top of one of them
    <Dialog open={!!req} onOpenChange={(o) => !o && close(false)}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            {icon}
            {req?.title || t('confirm.title')}
          </DialogTitle>
        </DialogHeader>
        <DialogDescription className="px-4 pb-4 pt-1 text-sm leading-6 text-secondary-fg sm:px-6">
          {req?.message}
        </DialogDescription>
        <DialogFooter>{buttons}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
