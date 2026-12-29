'use client';
/**
 * Reject one or many requests from the Approvals list without opening each one: a small window with
 * an optional reason (the employee sees it) and a red Reject button.
 *
 *   <RejectDialog open={!!target} names={['Dara Kim']} busy={busy}
 *     onConfirm={(comment) => decide(ids, 'REJECTED', comment)} onClose={() => setTarget(null)} />
 *
 * Radix dialog: the Approvals list opens it only while no NextUI modal is open or closing (the caller
 * uses whenNoNextUiModal), so two focus traps never run at once.
 */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Textarea } from '@/components/ui/textarea';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const MAX = 1000;

export default function RejectDialog({
  open,
  names,
  busy,
  onConfirm,
  onClose
}: {
  open: boolean;
  /** the people whose requests are rejected (one name, or several for a bulk reject) */
  names: string[];
  busy?: boolean;
  onConfirm: (comment: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [comment, setComment] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (open) setComment('');
  }, [open]);

  const many = names.length > 1;
  const name = names[0] ?? '';
  const send = () => onConfirm(comment.trim());

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent
        size="sm"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          ref.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="line-clamp-2">
            {many
              ? t('rq.rejectManyTitle', { n: names.length })
              : t('rq.rejectTitle', { name })}
          </DialogTitle>
          <DialogDescription>
            {many ? t('rq.rejectManyHint') : t('rq.rejectHint', { name })}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="py-3">
          <FormField
            label={t('rq.rejectComment')}
            help={t('rq.chars', { n: comment.length, max: MAX })}
          >
            <Textarea
              ref={ref}
              value={comment}
              maxLength={MAX}
              placeholder={t('rq.rejectPh')}
              onChange={(e) => setComment(e.target.value)}
              onKeyDown={(e) => {
                // Ctrl/⌘ + Enter sends, as in a chat box
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  send();
                }
              }}
              className="min-h-24 text-base sm:text-sm"
            />
          </FormField>
        </DialogBody>
        <DialogFooter>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" loading={busy} onClick={send}>
            {many
              ? t('rq.rejectN', { n: names.length }).replace('…', '')
              : t('review.reject')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
