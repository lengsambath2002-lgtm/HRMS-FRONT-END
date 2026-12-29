'use client';
/**
 * RequestFooter: the sticky footer of the leave and overtime forms (Cancel + Send), inside a
 * DialogContent. While sending, the Send button shows the shared spinner and keeps its label
 * (aria-busy), so it never turns into an unlabelled spinner.
 *
 * How to use:
 *   <RequestFooter onCancel={close} onSubmit={send} submitLabel={t('rf.applyLeave')}
 *     loading={busy} disabled={noApprover} />
 */
import * as React from 'react';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { useI18n } from '@/lib/i18n/LanguageProvider';

export interface RequestFooterProps {
  onCancel: () => void;
  onSubmit: () => void;
  submitLabel: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
}

export function RequestFooter({
  onCancel,
  onSubmit,
  submitLabel,
  loading,
  disabled
}: RequestFooterProps) {
  const { t } = useI18n();
  return (
    <DialogFooter>
      <Button type="button" variant="secondary" onClick={onCancel}>
        {t('rf.cancel')}
      </Button>
      <Button
        type="button"
        onClick={onSubmit}
        loading={loading}
        disabled={disabled}
      >
        {submitLabel}
      </Button>
    </DialogFooter>
  );
}

export default RequestFooter;
