'use client';
/**
 * Shared bits of the My requests and Approvals lists: the kind filter, a row's one-line summary, its
 * dates, its length (days / hours), its reason and attachment, and who it waits for now.
 *
 *   <StatusTabs label=… options={[{ key: 'OPEN', label: 'Open', count: 3 }]} value=… onChange=… />
 *     The status filter: a segmented control (the main filter of both pages). Each option is a
 *     toggle button whose name starts with its label and count ("Open 3").
 *   <KindSelect value={kind} onChange={…} counts={…} />
 *     The quieter "Type" filter (All types / Leave / Overtime / Forms) as a native select.
 *   <WaitingLine r={row} />   "Waiting for Dara Kim · Step 1 of 2" (open), "By Dara Kim" (decided)
 *   <PersonAvatar person={…} />  photo, or initials on a tinted circle
 */
import React from 'react';
import { Paperclip2 } from 'iconsax-react';
import { fmtDay, fmtRange } from '@/lib/listFormat';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { NativeSelect } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import type { DocFilter, RequestItem } from '@/features/requests/api/requests';
import { answerText, timeText } from './forms/FormAnswers';

export type KindFilter = '' | 'leave' | 'overtime' | 'forms';

export const KIND_FILTERS: KindFilter[] = ['', 'leave', 'overtime', 'forms'];

/** ?doc=leave|overtime|forms (also the old ?type=overtime|forms links). */
export function kindFromParams(p: URLSearchParams | null): KindFilter {
  const v = p?.get('doc') ?? p?.get('type') ?? '';
  return v === 'leave' || v === 'overtime' || v === 'forms' ? v : '';
}

export const kindLabel = (k: KindFilter, t: (key: string) => string) =>
  k === ''
    ? t('list.all')
    : k === 'leave'
    ? t('nav.leave')
    : k === 'overtime'
    ? t('nav.overtime')
    : t('forms.tab');

export const docOf = (k: KindFilter): DocFilter => k;

/** The row's one line: the server's summary, else the first two answers. */
export function useRowSummary() {
  const { t, lang } = useI18n();
  return (r: RequestItem) =>
    r.summary ||
    (r.fields ?? [])
      .filter(
        (f) =>
          f.type !== 'FILE' &&
          r.values?.[f.key] !== undefined &&
          r.values?.[f.key] !== ''
      )
      .slice(0, 2)
      .map((f) => answerText(f, r.values[f.key], lang, t))
      .join(' · ');
}

/** When it is about: leave dates, the overtime day and hours, else the day it was sent. */
export function useRowWhen() {
  const { lang } = useI18n();
  return (r: RequestItem) => {
    if (r.kind === 'OVERTIME' && r.startDate)
      return `${fmtDay(r.startDate, lang)}${
        r.startTime && r.endTime
          ? ` · ${timeText(r.startTime)}–${timeText(r.endTime)}`
          : ''
      }`;
    if (r.startDate)
      return r.endDate && r.endDate !== r.startDate
        ? fmtRange(r.startDate, r.endDate, lang)
        : fmtDay(r.startDate, lang);
    return fmtDay(r.submittedAt?.slice(0, 10), lang);
  };
}

/** How long: "2 days" / "½ day" for leave, "2h 30m" for overtime, '' when the kind has none. */
export function lengthText(
  r: RequestItem,
  t: (k: string, v?: Record<string, string | number>) => string
): string {
  if (r.days != null && r.days > 0) {
    const n = Number.isInteger(r.days) ? String(r.days) : String(r.days);
    return t(r.days <= 1 ? 'rq.dayOne' : 'rq.dayMany', { n });
  }
  if (r.minutes != null && r.minutes > 0) {
    const h = Math.floor(r.minutes / 60);
    const m = r.minutes % 60;
    return m ? t('rq.hoursMinutes', { h, m }) : t('rq.hours', { h });
  }
  return '';
}

/** The reason the person wrote (leave, overtime, or a form field named "reason"). */
export const reasonOf = (r: RequestItem): string => {
  const v = r.values?.reason;
  return typeof v === 'string' ? v.trim() : '';
};

/** True when the request carries a file (leave attachment or a FILE answer). */
export const hasAttachment = (r: RequestItem): boolean =>
  !!r.file ||
  (r.fields ?? []).some((f) => f.type === 'FILE' && !!r.values?.[f.key]);

/** The open step: { level, total, name } or null (decided, or waiting for HR). */
export function currentStep(r: RequestItem) {
  if (r.status !== 'PENDING' && r.status !== 'IN_APPROVAL') return null;
  if (r.waitingForHr) return null;
  const turn = r.steps.find((s) => !s.decision);
  if (!turn) return null;
  return {
    level: turn.level,
    total: r.steps.length,
    name: turn.approver.fullName ?? turn.approver.loginId ?? ''
  };
}

/**
 * Who the request waits for now (open), or who decided it. One short line under the status chip:
 * "Waiting for Dara Kim · Step 1 of 2", "Your turn · Step 2 of 2", "Waiting for HR", "By Dara Kim".
 */
export function WaitingLine({
  r,
  className
}: {
  r: RequestItem;
  className?: string;
}) {
  const { t } = useI18n();
  const open = r.status === 'PENDING' || r.status === 'IN_APPROVAL';
  if (!open) {
    if (!r.decidedBy) return null;
    return (
      <span className={cn('block text-xs text-muted-foreground', className)}>
        {t('rq.decidedBy', { name: r.decidedBy })}
      </span>
    );
  }
  if (r.waitingForHr || !r.steps.length)
    return (
      <span className={cn('block text-xs text-muted-foreground', className)}>
        {t('rq.waitingHr')}
      </span>
    );
  const step = currentStep(r);
  if (!step) return null;
  const mine = !r.mine && r.canDecide;
  return (
    <span className={cn('block text-xs text-muted-foreground', className)}>
      <span className={mine ? 'font-medium text-primary-text' : undefined}>
        {mine ? t('rq.yourTurn') : t('rq.waitingFor', { name: step.name })}
      </span>
      {step.total > 1 && (
        <>
          {' · '}
          <span className="whitespace-nowrap tabular-nums">
            {t('rq.stepOf', { n: step.level, m: step.total })}
          </span>
        </>
      )}
    </span>
  );
}

/**
 * The approval line as dots (decorative; WaitingLine says it in words): approved steps green,
 * a rejected one red, the current one an indigo ring, the rest gray.
 */
export function StepDots({ r }: { r: RequestItem }) {
  if (r.steps.length < 2) return null;
  const open = r.status === 'PENDING' || r.status === 'IN_APPROVAL';
  const turn = open ? r.steps.find((s) => !s.decision)?.level : undefined;
  return (
    <span aria-hidden className="inline-flex items-center gap-1">
      {r.steps.map((s, i) => (
        <React.Fragment key={s.level}>
          {i > 0 && (
            <span
              className={cn(
                'h-px w-2',
                s.decision || r.steps[i - 1].decision
                  ? 'bg-success-text/50'
                  : 'bg-gray-300 dark:bg-gray-600'
              )}
            />
          )}
          <span
            className={cn(
              'h-2 w-2 rounded-full',
              s.decision === 'APPROVED'
                ? 'bg-success-text'
                : s.decision === 'REJECTED'
                ? 'bg-danger-text'
                : s.level === turn
                ? 'bg-background ring-2 ring-primary'
                : 'bg-gray-300 dark:bg-gray-600'
            )}
          />
        </React.Fragment>
      ))}
    </span>
  );
}

/** Small "has a file" mark (paperclip + hidden text). */
export function AttachmentMark() {
  const { t } = useI18n();
  return (
    <span
      className="inline-flex shrink-0 items-center text-muted-foreground"
      title={t('rq.hasAttachment')}
    >
      <Paperclip2 size={14} color="currentColor" aria-hidden />
      <span className="sr-only">{t('rq.hasAttachment')}</span>
    </span>
  );
}

/** A request's length as a quiet chip ("2 days", "3h 30m"). */
export function LengthChip({ text }: { text: string }) {
  if (!text) return null;
  return (
    <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium tabular-nums text-secondary-fg dark:bg-white/10">
      {text}
    </span>
  );
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join('')
    .toUpperCase();

/** A person's photo, or their initials on a soft indigo circle (decorative: the name is next to it). */
export function PersonAvatar({
  name,
  photo,
  size = 36
}: {
  name: string;
  photo?: string | null;
  size?: number;
}) {
  const style = { width: size, height: size };
  if (photo && /^(https?:|\/|data:)/.test(photo))
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo}
        alt=""
        aria-hidden
        style={style}
        className="shrink-0 rounded-full object-cover"
      />
    );
  return (
    <span
      aria-hidden
      style={style}
      className="flex shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/25 dark:text-indigo-200"
    >
      {initials(name) || '?'}
    </span>
  );
}

export type StatusOption<K extends string> = {
  key: K;
  label: string;
  count?: number;
  /** optional small icon before the word (decorative; e.g. the attendance kind's shape and colour) */
  icon?: React.ReactNode;
};

/**
 * The status filter as a segmented control: the main filter of the page, so it is the strongest
 * control under the header. Toggle buttons (aria-pressed) whose names are "Open 3", "All 12".
 * On a phone it fills the width and scrolls sideways if Khmer labels do not fit.
 */
export function StatusTabs<K extends string>({
  label,
  options,
  value,
  onChange,
  className
}: {
  label: string;
  options: StatusOption<K>[];
  value: K;
  onChange: (k: K) => void;
  className?: string;
}) {
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = box.current;
    const on = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !on || el.scrollWidth <= el.clientWidth) return;
    const left = on.offsetLeft - 8;
    const right = on.offsetLeft + on.offsetWidth + 8 - el.clientWidth;
    if (left < el.scrollLeft) el.scrollLeft = left;
    else if (right > el.scrollLeft) el.scrollLeft = right;
  }, [value, options.length]);
  return (
    <div
      ref={box}
      className={cn(
        '-mx-1 overflow-x-auto px-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        className
      )}
    >
      <div
        role="group"
        aria-label={label}
        className="inline-flex min-w-full gap-1 rounded-xl bg-gray-100 p-1 dark:bg-white/5 sm:min-w-0"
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
                // phones: the count big on top, the word under it, so five states fit 358px (also in
                // Khmer); from sm: one line with a count pill. DOM order stays "Open 3" for its name.
                'flex min-h-12 min-w-[4.25rem] flex-1 shrink-0 flex-col-reverse items-center justify-center gap-0.5 rounded-lg px-2 py-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-10 sm:min-w-0 sm:flex-none sm:flex-row sm:gap-1.5 sm:px-4 sm:py-0',
                on
                  ? 'bg-background text-foreground shadow-sm ring-1 ring-black/5 dark:bg-gray-800 dark:ring-white/10'
                  : 'text-secondary-fg hover:bg-white/60 hover:text-foreground dark:hover:bg-white/5'
              )}
            >
              <span
                className={cn(
                  'inline-flex items-center gap-1 whitespace-nowrap text-xs sm:text-sm',
                  on ? 'font-semibold' : 'font-medium'
                )}
              >
                {o.icon ? (
                  <span aria-hidden className="flex shrink-0">
                    {o.icon}
                  </span>
                ) : null}
                {o.label}
              </span>
              {o.count !== undefined && (
                <span
                  className={cn(
                    'text-base font-semibold tabular-nums leading-tight sm:min-w-5 sm:rounded-full sm:px-1.5 sm:text-center sm:text-xs sm:font-medium sm:leading-normal',
                    on
                      ? 'text-primary-text sm:bg-primary sm:text-primary-foreground'
                      : 'sm:bg-gray-200 sm:text-secondary-fg sm:dark:bg-white/10'
                  )}
                >
                  {o.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The "Type" filter: a quiet native select, with the open count per kind when known. */
export function KindSelect({
  value,
  onChange,
  counts,
  className
}: {
  value: KindFilter;
  onChange: (k: KindFilter) => void;
  /** open requests per kind (Approvals); left out on My requests */
  counts?: (k: KindFilter) => number | undefined;
  className?: string;
}) {
  const { t } = useI18n();
  const text = (k: KindFilter) => {
    const label = k === '' ? t('rq.kindAll') : kindLabel(k, t);
    const n = counts?.(k);
    return n ? t('rq.kindCount', { label, n }) : label;
  };
  return (
    <NativeSelect
      aria-label={t('rq.kind')}
      value={value || 'all'}
      onChange={(e) =>
        onChange(e.target.value === 'all' ? '' : (e.target.value as KindFilter))
      }
      wrapperClassName={cn('min-w-0 sm:w-44', className)}
    >
      {KIND_FILTERS.map((k) => (
        <option key={k || 'all'} value={k || 'all'}>
          {text(k)}
        </option>
      ))}
    </NativeSelect>
  );
}
