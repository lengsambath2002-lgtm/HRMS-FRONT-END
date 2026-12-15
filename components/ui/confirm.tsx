'use client';
import React, { useEffect, useState } from 'react';
import { Button } from '@nextui-org/react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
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
    // a Radix dialog like the app's other windows, so it also works on top of one of them
    <Dialog open={!!req} onOpenChange={(o) => !o && close(false)}>
      <DialogContent className="gap-0 p-0 sm:max-w-sm sm:rounded-2xl">
        <DialogHeader className="px-6 pb-2 pt-5">
          <DialogTitle className="flex items-center gap-3 text-base font-semibold">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                danger
                  ? 'bg-red-50 text-red-600'
                  : 'bg-indigo-50 text-indigo-600'
              }`}
            >
              <Danger size={18} color="currentColor" variant="Bold" />
            </span>
            {req?.title || t('confirm.title')}
          </DialogTitle>
        </DialogHeader>
        <DialogDescription className="px-6 py-2 text-sm leading-6 text-gray-600 dark:text-gray-300">
          {req?.message}
        </DialogDescription>
        <DialogFooter className="flex-row justify-end gap-2 px-6 pb-5 pt-3">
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
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
