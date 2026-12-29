'use client';
/**
 * ErrorState: a load that failed, with a Retry button. Every data load renders it on failure
 * (a toast alone is not enough, and an empty state would be wrong).
 *
 * How to use:
 *   if (error) return <ErrorState message={t('list.loadFailed', { msg: error })} onRetry={reload} />;
 *   <ErrorState compact message={…} />    // inline, inside a card or form
 *
 * role="alert" announces it; the Retry label is t('list.retry').
 */
import * as React from 'react';
import { Danger } from 'iconsax-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { cn } from '@/lib/utils';

export interface ErrorStateProps {
  message: React.ReactNode;
  onRetry?: () => void;
  /** optional bold first line above the message */
  title?: React.ReactNode;
  /** left-aligned box without the large padding */
  compact?: boolean;
  className?: string;
}

export function ErrorState({
  message,
  onRetry,
  title,
  compact,
  className
}: ErrorStateProps) {
  const { t } = useI18n();
  return (
    <div
      role="alert"
      className={cn(
        'flex rounded-2xl border border-red-200 bg-danger-soft text-danger-text dark:border-red-500/30',
        compact
          ? 'flex-wrap items-start gap-3 p-4'
          : 'flex-col items-center gap-3 px-6 py-10 text-center',
        className
      )}
    >
      <Danger
        size={compact ? 20 : 28}
        color="currentColor"
        aria-hidden
        className="shrink-0"
      />
      <div className={cn('min-w-0 space-y-1', compact && 'flex-1')}>
        {title && <p className="text-sm font-semibold">{title}</p>}
        <p className="break-words text-sm">{message}</p>
      </div>
      {onRetry && (
        <Button
          variant="secondary"
          size={compact ? 'sm' : 'md'}
          onClick={onRetry}
          className="text-foreground"
        >
          {t('list.retry')}
        </Button>
      )}
    </div>
  );
}

export default ErrorState;
