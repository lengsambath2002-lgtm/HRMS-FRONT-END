'use client';
/**
 * Controls shared by Approvals and My requests, so both pages look and filter the same way:
 * the row of tabs on top, the search box and the period menu.
 *
 *   <SearchBox value={q} onChange={setQ} placeholder={t('x.search')} label={t('x.searchLabel')} />
 *     The only search field of the app: leading icon, type="search", a clear button. `label` is
 *     its accessible name (defaults to the placeholder).
 *   <RequestTabs label={…} options={[{ key, label, count }]} value={k} onChange={setK} />
 *     Underline tabs (arrow keys move between them); a count is red = waiting for action.
 *   <PeriodSelect value={p} onChange={setP} pastYears={3} />   (a NativeSelect)
 *   selectCls: Input look for a native <select> (prefer NativeSelect from components/ui/select).
 */
import React from 'react';
import { CloseCircle, SearchNormal1 } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { isoDay } from '@/lib/listFormat';
import { cn } from '@/lib/utils';
import { INPUT_CLASSES } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { IconButton } from '@/components/ui/icon-button';

/** Input look for a native select (kept for existing callers; new code uses NativeSelect). */
export const selectCls = cn(INPUT_CLASSES, 'w-auto');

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
    <NativeSelect
      aria-label={t('review.period')}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      wrapperClassName="w-auto min-w-0"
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
    </NativeSelect>
  );
}

export function SearchBox({
  value,
  onChange,
  placeholder,
  label,
  className,
  autoFocus
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  /** accessible name (default: the placeholder) */
  label?: string;
  className?: string;
  autoFocus?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className={cn('relative block w-full', className)}>
      <SearchNormal1
        size={16}
        color="currentColor"
        aria-hidden
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label || placeholder}
        autoFocus={autoFocus}
        className={cn(
          INPUT_CLASSES,
          'pl-9 pr-10 [&::-webkit-search-cancel-button]:appearance-none'
        )}
      />
      {value && (
        <IconButton
          label={t('ui.clearSearch')}
          tooltip={false}
          size="sm"
          onClick={() => onChange('')}
          icon={<CloseCircle size={16} color="currentColor" />}
          className="absolute right-1 top-1/2 -translate-y-1/2"
        />
      )}
    </div>
  );
}

/** One row of underline tabs; on a phone it scrolls sideways. Arrow keys move between tabs. */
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
  const { t } = useI18n();
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  // keep the chosen tab in view when the row scrolls sideways (only after a change)
  const first = React.useRef(true);
  const activeIndex = options.findIndex((o) => o.key === value);
  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    refs.current[activeIndex]?.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest'
    });
  }, [activeIndex]);
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const last = options.length - 1;
    const next =
      e.key === 'ArrowRight'
        ? i === last
          ? 0
          : i + 1
        : e.key === 'ArrowLeft'
        ? i === 0
          ? last
          : i - 1
        : e.key === 'Home'
        ? 0
        : e.key === 'End'
        ? last
        : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(options[next].key);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      className="no-scrollbar mb-4 flex w-full items-stretch gap-1 overflow-x-auto border-b border-border"
    >
      {options.map((o, i) => {
        const on = o.key === value;
        const n = o.count;
        return (
          <button
            key={o.key}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.key)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              'relative inline-flex min-h-10 shrink-0 items-center justify-center gap-2 whitespace-normal px-3 py-2 text-center text-sm font-medium transition-colors after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              on
                ? 'font-semibold text-primary-text after:bg-primary'
                : 'text-secondary-fg after:bg-transparent hover:text-foreground'
            )}
          >
            {o.label}
            {!!n && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-semibold tabular-nums text-white">
                <span aria-hidden>{n > 99 ? '99+' : n}</span>
                <span className="sr-only">{t('nav.waiting', { n })}</span>
              </span>
            )}
          </button>
        );
      })}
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
