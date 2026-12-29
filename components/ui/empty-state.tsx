'use client';
/**
 * EmptyState: "nothing here yet" for a list, panel or widget (replaces no_data.svg images, bare
 * <p>s and "No data" table cells). Not for failures: use ErrorState.
 *
 * How to use:
 *   <EmptyState icon={<DocumentText size={40} color="currentColor" />} title={t('my.none')}
 *     hint={t('my.noneHint')} action={<Button onClick={openNew}>{t('my.new')}</Button>} />
 *   <EmptyState compact title={t('x.none')} />          // inside a card: smaller, no border
 *
 * The icon is decorative (gray-400, aria-hidden); the title says what is empty.
 */
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface EmptyStateProps {
  title: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  /** smaller padding and no dashed border (inside a card or dialog) */
  compact?: boolean;
  className?: string;
}

export function EmptyState({
  title,
  hint,
  icon,
  action,
  compact,
  className
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-2 text-center',
        compact
          ? 'px-4 py-6'
          : 'rounded-2xl border border-dashed border-border px-6 py-12',
        className
      )}
    >
      {icon && (
        <span
          aria-hidden
          className="mb-1 flex text-gray-400 dark:text-gray-500"
        >
          {icon}
        </span>
      )}
      <p className="text-sm font-semibold text-foreground">{title}</p>
      {hint && <p className="max-w-sm text-sm text-muted-foreground">{hint}</p>}
      {action && (
        <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>
      )}
    </div>
  );
}

export default EmptyState;
