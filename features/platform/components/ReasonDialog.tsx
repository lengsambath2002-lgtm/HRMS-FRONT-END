'use client';
/**
 * ReasonDialog: the one "do this, and say why" dialog of the platform pages (reject, suspend,
 * close a company, reset an HR admin's password). Detail-dialog pattern (docs/UI_REVIEW.md §4.2):
 * the reason is a required FormField inside the body, never a second stacked modal.
 *
 * How to use:
 *   <ReasonDialog open={!!target} title={t('plat.suspendTitle', { name })} help={t('plat.suspendHelp')}
 *     confirmLabel={t('plat.suspend')} danger busy={busy}
 *     onClose={() => setTarget(null)} onConfirm={(reason) => act(() => suspend(id, reason), …)} />
 *
 * `children` go between the help text and the reason (e.g. who gets the new password).
 * The reason is trimmed; an empty one shows "Give a reason." under the field and is not sent.
 * onConfirm returns true when done: the dialog then closes itself.
 */
import * as React from 'react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { FormField } from '@/components/ui/form-field';
import { useI18n } from '@/lib/i18n/LanguageProvider';

export interface ReasonDialogProps {
  open: boolean;
  title: string;
  help?: React.ReactNode;
  confirmLabel: string;
  /** red confirm button (reject, suspend, close) */
  danger?: boolean;
  busy?: boolean;
  /** extra condition for the confirm button (e.g. nobody chosen yet) */
  confirmDisabled?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<boolean | void> | boolean | void;
  children?: React.ReactNode;
}

export default function ReasonDialog({
  open,
  title,
  help,
  confirmLabel,
  danger,
  busy,
  confirmDisabled,
  onClose,
  onConfirm,
  children
}: ReasonDialogProps) {
  const { t } = useI18n();
  const [reason, setReason] = React.useState('');
  const [tried, setTried] = React.useState(false);
  const fieldRef = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    if (open) {
      setReason('');
      setTried(false);
    }
  }, [open]);

  const missing = !reason.trim();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || confirmDisabled) return;
    if (missing) {
      setTried(true);
      fieldRef.current?.focus();
      return;
    }
    const done = await onConfirm(reason.trim());
    if (done) onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent size="md">
        <form
          onSubmit={submit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogHeader>
            <DialogTitle className="break-words">{title}</DialogTitle>
            {help && <DialogDescription>{help}</DialogDescription>}
          </DialogHeader>
          <DialogBody className="space-y-4 pb-4">
            {children}
            <FormField
              label={t('plat.reason')}
              required
              help={t('plat.reasonHelp')}
              error={tried && missing ? t('plat.reasonNeeded') : undefined}
            >
              <Textarea
                ref={fieldRef}
                value={reason}
                maxLength={1000}
                rows={3}
                onChange={(e) => setReason(e.target.value)}
              />
            </FormField>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('plat.cancel')}
            </Button>
            <Button
              type="submit"
              variant={danger ? 'danger' : 'primary'}
              loading={busy}
              disabled={confirmDisabled}
            >
              {confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
