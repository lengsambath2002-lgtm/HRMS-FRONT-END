'use client';
/** Small controls shared by the list pages: a period stepper, filter chips and a status badge. */
import React from 'react';
import { ArrowLeft2, ArrowRight2 } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';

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
    <div className="inline-flex shrink-0 items-center self-start rounded-full bg-gray-100 p-0.5 dark:bg-gray-800 sm:self-auto">
      <button
        type="button"
        onClick={onPrev}
        aria-label={t('list.previous')}
        className="rounded-full p-1.5 text-gray-600 hover:bg-white dark:text-gray-300 dark:hover:bg-gray-700"
      >
        <ArrowLeft2 size={16} color="currentColor" />
      </button>
      <span className="min-w-[64px] px-1.5 text-center text-sm font-semibold tabular-nums text-gray-800 dark:text-white">
        {label}
      </span>
      <button
        type="button"
        onClick={onNext}
        disabled={nextDisabled}
        aria-label={t('list.next')}
        className="rounded-full p-1.5 text-gray-600 hover:bg-white disabled:opacity-30 dark:text-gray-300 dark:hover:bg-gray-700"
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
      role="radiogroup"
      aria-label={label}
      className="-mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1 pb-1 pr-6 [-ms-overflow-style:none] [mask-image:linear-gradient(to_right,black_calc(100%-2rem),transparent)] [scrollbar-width:none] sm:pr-1 sm:[mask-image:none] [&::-webkit-scrollbar]:hidden"
    >
      {options.map((o) => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.key)}
            className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition ${
              on
                ? 'bg-indigo-600 font-medium text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300'
            }`}
          >
            {o.label}
            {o.count !== undefined && (
              <span
                className={`rounded-full px-1.5 text-[11px] ${
                  on
                    ? 'bg-white/25'
                    : 'bg-white text-gray-500 dark:bg-gray-700 dark:text-gray-300'
                }`}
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

const STATUS_STYLE: Record<string, string> = {
  REQUEST:
    'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300',
  PENDING:
    'bg-sky-50 text-sky-700 ring-sky-200 dark:bg-sky-500/10 dark:text-sky-300',
  ACCEPTED:
    'bg-green-50 text-green-700 ring-green-200 dark:bg-green-500/10 dark:text-green-300',
  REJECTED:
    'bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/10 dark:text-red-300',
  CANCELLED:
    'bg-gray-100 text-gray-500 ring-gray-200 line-through decoration-gray-400 dark:bg-gray-800 dark:text-gray-400'
};

/** Status of a leave or overtime request, in words people use. */
export function RequestStatus({ status }: { status?: string }) {
  const { t } = useI18n();
  const s = (status || '').toUpperCase();
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
        STATUS_STYLE[s] ?? 'bg-gray-100 text-gray-600 ring-gray-200'
      }`}
    >
      {STATUS_STYLE[s] ? t(`list.status.${s}`) : status || '—'}
    </span>
  );
}
