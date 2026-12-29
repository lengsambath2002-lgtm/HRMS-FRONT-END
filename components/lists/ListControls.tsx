'use client';
/**
 * Small controls shared by the list pages: a period stepper, filter chips and a status badge.
 *
 *   <PeriodStepper label="2026" onPrev={…} onNext={…} nextDisabled />
 *   <FilterChips label={t('x.status')} options={[{ key: 'all', label: t('list.all'), count: 4 }]}
 *     value={k} onChange={setK} />      // toggle chips: role="group" + aria-pressed
 *   <RequestStatus status="ACCEPTED" />  // Badge with statusTone('request', …)
 */
import React from 'react';
import { ArrowLeft2, ArrowRight2 } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Badge } from '@/components/ui/badge';
import { isKnownStatus, statusTone } from '@/lib/ui/status';
import { cn } from '@/lib/utils';

/** ◀ label ▶ — for a year or a month. */
export function PeriodStepper({
  label,
  onPrev,
  onNext,
  nextDisabled
}: {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  nextDisabled?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="inline-flex shrink-0 items-center self-start rounded-lg border border-input bg-background sm:self-auto">
      <button
        type="button"
        onClick={onPrev}
        aria-label={t('list.previous')}
        className="inline-flex h-10 w-10 items-center justify-center rounded-l-lg text-secondary-fg hover:bg-gray-50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
      >
        <ArrowLeft2 size={16} color="currentColor" />
      </button>
      <span
        aria-live="polite"
        className="min-w-[64px] px-1.5 text-center text-sm font-semibold tabular-nums text-foreground"
      >
        {label}
      </span>
      <button
        type="button"
        onClick={onNext}
        disabled={nextDisabled}
        aria-label={t('list.next')}
        className="inline-flex h-10 w-10 items-center justify-center rounded-r-lg text-secondary-fg hover:bg-gray-50 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 dark:hover:bg-white/5"
      >
        <ArrowRight2 size={16} color="currentColor" />
      </button>
    </div>
  );
}

/** A row of choices that scrolls sideways on narrow screens. */
export function FilterChips<K extends string>({
  options,
  value,
  onChange,
  label
}: {
  options: { key: K; label: string; count?: number }[];
  value: K;
  onChange: (k: K) => void;
  label: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="-mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1 pb-1 pr-6 [-ms-overflow-style:none] [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] [scrollbar-width:none] sm:pr-1 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden"
    >
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.key)}
            className={cn(
              'flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background md:min-h-8 md:px-3',
              on
                ? 'bg-primary font-medium text-primary-foreground'
                : 'bg-gray-100 text-secondary-fg hover:bg-gray-200 hover:text-foreground dark:bg-white/5 dark:hover:bg-white/10'
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span
                className={cn(
                  'rounded-full px-1.5 text-xs tabular-nums',
                  on
                    ? 'bg-white/25'
                    : 'bg-background text-secondary-fg dark:bg-white/10'
                )}
              >
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Status of a leave or overtime request, in words people use (Badge + statusTone). */
export function RequestStatus({ status }: { status?: string }) {
  const { t } = useI18n();
  const s = (status || '').toUpperCase();
  // the list statuses with a label in list.status.*
  const known = [
    'REQUEST',
    'PENDING',
    'ACCEPTED',
    'REJECTED',
    'CANCELLED'
  ].includes(s);
  return (
    <Badge
      nowrap
      tone={isKnownStatus('request', s) ? statusTone('request', s) : 'neutral'}
      className={s === 'CANCELLED' ? 'line-through decoration-1' : undefined}
    >
      {known ? t(`list.status.${s}`) : status || '—'}
    </Badge>
  );
}
