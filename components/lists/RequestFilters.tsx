'use client';
/**
 * Controls shared by Approvals and My requests, so both pages look and filter the same way:
 * the row of tabs on top, the search box and the period menu.
 */
import React from 'react';
import { SearchNormal1 } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { isoDay } from '@/lib/listFormat';
import { cn } from '@/lib/utils';

export const selectCls =
  'h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200';

/** A named period, or an earlier year as its number ("2025"). */
export type Period = 'recent' | 'thisMonth' | 'lastMonth' | 'thisYear' | string;
const NAMED = ['recent', 'thisMonth', 'lastMonth', 'thisYear'];

/** First and last day of a period, as yyyy-mm-dd. */
export function periodRange(p: Period): [string, string] {
  const now = new Date();
  const y = now.getFullYear(),
    m = now.getMonth();
  if (p === 'thisMonth')
    return [isoDay(new Date(y, m, 1)), isoDay(new Date(y, m + 1, 0))];
  if (p === 'lastMonth')
    return [isoDay(new Date(y, m - 1, 1)), isoDay(new Date(y, m, 0))];
  if (p === 'thisYear') return [`${y}-01-01`, `${y}-12-31`];
  if (/^\d{4}$/.test(p)) return [`${p}-01-01`, `${p}-12-31`];
  // recent and upcoming: a month back, three months ahead
  return [
    isoDay(new Date(y, m, now.getDate() - 30)),
    isoDay(new Date(y, m + 3, now.getDate()))
  ];
}

export function PeriodSelect({
  value,
  onChange,
  pastYears = 0
}: {
  value: Period;
  onChange: (p: Period) => void;
  /** also offer this many earlier years (My requests looks back; Approvals does not) */
  pastYears?: number;
}) {
  const { t } = useI18n();
  const y = new Date().getFullYear();
  const years = Array.from({ length: pastYears }, (_, i) => String(y - 1 - i));
  return (
    <select
      aria-label={t('review.period')}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`${selectCls} min-w-0 truncate`}
    >
      {NAMED.map((p) => (
        <option key={p} value={p}>
          {t(`review.periods.${p}`)}
        </option>
      ))}
      {years.map((yr) => (
        <option key={yr} value={yr}>
          {yr}
        </option>
      ))}
    </select>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="relative block">
      <span className="sr-only">{placeholder}</span>
      <SearchNormal1
        size={16}
        color="#9CA3AF"
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
      />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${selectCls} w-full pl-9`}
      />
    </label>
  );
}

/** One row of tabs; on a phone it scrolls sideways, with a fade showing there is more. */
export function RequestTabs<K extends string>({
  label,
  options,
  value,
  onChange
}: {
  label: string;
  options: { key: K; label: string; count?: number }[];
  value: K;
  onChange: (k: K) => void;
}) {
  return (
    <div className="relative mb-4">
      <div
        role="tablist"
        aria-label={label}
        className="flex gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1 dark:bg-gray-800 sm:inline-flex sm:overflow-visible"
      >
        {options.map((o) => {
          const on = o.key === value;
          const n = o.count;
          return (
            <button
              key={o.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => onChange(o.key)}
              className={cn(
                'flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-medium transition sm:px-5',
                on
                  ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-950 dark:text-white'
                  : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
              )}
            >
              {o.label}
              {!!n && (
                <span className="min-w-[20px] rounded-full bg-red-500 px-1.5 text-center text-[11px] font-semibold leading-5 text-white">
                  {n > 99 ? '99+' : n}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <div className="pointer-events-none absolute inset-y-0 right-0 w-8 rounded-r-xl bg-gradient-to-l from-gray-100 to-transparent dark:from-gray-800 sm:hidden" />
    </div>
  );
}

/** Lower-cased text of the given values contains the query (empty query matches everything). */
export function matches(q: string, ...values: unknown[]) {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return values.some(
    (v) => v != null && v !== '' && String(v).toLowerCase().includes(s)
  );
}
