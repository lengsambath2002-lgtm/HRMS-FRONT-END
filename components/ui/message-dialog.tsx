'use client';
/**
 * @deprecated Result popups compete with toasts. Use `toast.success(...)` / `toast.error(...)`
 * from '@/components/ui/toast' instead. Kept only until stage 3 moves the last callers
 * (addLeave, addOverTime) to toast. Same props as before.
 */
import React from 'react';
import { TickCircle, CloseCircle } from 'iconsax-react';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/LanguageProvider';

interface MessageDialogProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'success' | 'error';
  message: string;
  title?: string;
}

export const MessageDialog: React.FC<MessageDialogProps> = ({
  isOpen,
  onClose,
  type,
  message,
  title
}) => {
  const { t } = useI18n();
  const dialogTitle =
    title || (type === 'success' ? t('ui.success') : t('ui.error'));
  return (
    <Dialog open={isOpen} onOpenChange={onClose} modal={true}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
        </DialogHeader>

        <div className="flex items-start gap-3 px-4 pb-4 sm:px-6">
          <span
            aria-hidden
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
              type === 'success'
                ? 'bg-success-soft text-success-text'
                : 'bg-danger-soft text-danger-text'
            }`}
          >
            {type === 'success' ? (
              <TickCircle size={20} color="currentColor" />
            ) : (
              <CloseCircle size={20} color="currentColor" />
            )}
          </span>
          <p className="flex-1 text-sm text-secondary-fg">{message}</p>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="secondary">
              {t('common.close')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
