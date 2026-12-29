'use client';
/**
 * ApproverList: the read-only, ordered list of people a new request goes to (leave and overtime
 * forms). No buttons: the approvers come from the org setup, the employee cannot change them.
 *
 * How to use:
 *   <ApproverList names={approvers.map((a) => a.managerName)} />
 */
import * as React from 'react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { cn } from '@/lib/utils';

export interface ApproverListProps {
  /** approver names, in approval order */
  names: (string | undefined | null)[];
  /** id of the list, so a visible heading can point at it with aria-labelledby */
  labelledBy?: string;
  className?: string;
}

export function ApproverList({
  names,
  labelledBy,
  className
}: ApproverListProps) {
  const { t } = useI18n();
  if (names.length === 0) {
    return (
      <p className={cn('text-sm text-muted-foreground', className)}>
        {t('rf.noApprover')}
      </p>
    );
  }
  return (
    <div className={className}>
      <ol aria-labelledby={labelledBy} className="flex flex-wrap gap-2">
        {names.map((name, i) => (
          <li
            key={`${i}-${name ?? ''}`}
            className="inline-flex min-h-8 items-center gap-2 rounded-full border border-border bg-background py-1 pl-1 pr-3 text-sm text-foreground"
          >
            <span
              aria-hidden
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold tabular-nums text-primary-text"
            >
              {i + 1}
            </span>
            <span className="break-words">{name || '—'}</span>
          </li>
        ))}
      </ol>
      <p className="mt-1.5 text-xs text-muted-foreground">
        {t('rf.approverHint')}
      </p>
    </div>
  );
}

export default ApproverList;
