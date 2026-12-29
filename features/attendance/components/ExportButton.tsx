'use client';
/**
 * ExportButton: the "Export Excel" action for attendance lists (team attendance, one person's days).
 * A secondary Button with the iconsax DocumentDownload icon and the label t('review.export');
 * replaces the old hand-drawn Excel SVG. Pass the same onClick / disabled as before.
 *
 * How to use:
 *   <ExportButton onClick={exportExcel} disabled={!rows.length} />
 */
import * as React from 'react';
import { DocumentDownload } from 'iconsax-react';
import { Button, type ButtonProps } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/LanguageProvider';

export default function ExportButton({
  children,
  ...props
}: Omit<ButtonProps, 'variant'>) {
  const { t } = useI18n();
  return (
    <Button type="button" variant="secondary" {...props}>
      <DocumentDownload size={18} color="currentColor" aria-hidden />
      {children ?? t('review.export')}
    </Button>
  );
}
