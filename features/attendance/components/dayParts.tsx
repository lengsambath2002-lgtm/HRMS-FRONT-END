'use client';
/**
 * Small shared pieces of the attendance screens: the icon and badge of a day kind (so a status is
 * never colour alone: each kind has its own shape and word), the list of a day's badges, a punch
 * cell ("08:14" + "Late 14 min") and the totals tiles.
 *
 * How to use:
 *   <DayBadge kind={dayKind(d, today)} />
 *   <DayTagList d={d} today={today} />
 *   <PunchTime time={d.checkIn} hint={...} />
 *   <TotalsGrid items={[{ key, label, value, tone }]} />
 */
import * as React from 'react';
import {
  Airplane,
  Calendar2,
  Clock,
  CloseCircle,
  Coffee,
  LoginCurve,
  LogoutCurve,
  Timer1,
  TickCircle,
  Warning2,
  MinusCirlce
} from 'iconsax-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { TONE_CLASSES, type Tone } from '@/lib/ui/status';
import { cn } from '@/lib/utils';
import { fmtTime } from '@/lib/listFormat';
import {
  type AttDay,
  type DayKind,
  KIND_TONE,
  dayTags,
  durationMinutes,
  kindKey
} from '../dayStatus';

const ICONS: Record<DayKind, React.ComponentType<any>> = {
  holiday: Calendar2,
  weekend: Coffee,
  leave: Airplane,
  excused: Airplane,
  absent: CloseCircle,
  missIn: LoginCurve,
  missOut: Warning2,
  late: Clock,
  early: LogoutCurve,
  working: Timer1,
  notIn: MinusCirlce,
  onTime: TickCircle
};

export function KindIcon({
  kind,
  size = 14,
  className
}: {
  kind: DayKind;
  size?: number;
  className?: string;
}) {
  const Icon = ICONS[kind];
  return (
    <Icon
      size={size}
      color="currentColor"
      variant={kind === 'onTime' || kind === 'absent' ? 'Bold' : 'Linear'}
      aria-hidden
      className={className}
    />
  );
}

/** The minutes a late arrival or early leave cost, from the day's flags. */
export function kindMinutes(d: AttDay, k: DayKind): number | null {
  if (k === 'late' && d.lateIn === 1) return durationMinutes(d.lateTime);
  if (k === 'early' && d.earlyOut === 1) return durationMinutes(d.earlyOutTime);
  return null;
}

/** One day kind as a badge: icon + word (+ "12 min" for late / early). */
export function DayBadge({
  kind,
  minutes,
  className
}: {
  kind: DayKind;
  minutes?: number | null;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <Badge
      tone={KIND_TONE[kind]}
      icon={<KindIcon kind={kind} size={13} />}
      nowrap
      className={className}
    >
      {t(kindKey(kind))}
      {minutes ? (
        <span className="tabular-nums">
          {' '}
          {t('att.minShort', { m: minutes })}
        </span>
      ) : null}
    </Badge>
  );
}

/** Every badge of a day (late and no check-out, …). */
export function DayTagList({
  d,
  today,
  className
}: {
  d: AttDay;
  today?: string;
  className?: string;
}) {
  return (
    <span className={cn('flex flex-wrap gap-1', className)}>
      {dayTags(d, today).map((k) => (
        <DayBadge key={k} kind={k} minutes={kindMinutes(d, k)} />
      ))}
    </span>
  );
}

/** A punch time, with a quiet dash when there is none and an optional small hint under it. */
export function PunchTime({
  time,
  hint,
  hintTone = 'warning'
}: {
  time?: string | null;
  hint?: React.ReactNode;
  hintTone?: 'warning' | 'danger' | 'muted';
}) {
  return (
    <span className="inline-flex flex-col leading-tight">
      <span
        className={cn(
          'tabular-nums',
          time ? 'font-medium text-foreground' : 'text-muted-foreground'
        )}
      >
        {time ? fmtTime(time) : '—'}
      </span>
      {hint ? (
        <span
          className={cn(
            'mt-0.5 whitespace-nowrap text-xs',
            hintTone === 'danger'
              ? 'text-danger-text'
              : hintTone === 'muted'
              ? 'text-muted-foreground'
              : 'text-warning-text'
          )}
        >
          {hint}
        </span>
      ) : null}
    </span>
  );
}

export type TotalItem = {
  key: string;
  label: string;
  value: React.ReactNode;
  tone?: Tone;
  icon?: DayKind;
};

/**
 * Totals for a period as quiet tiles (numbers first, a coloured icon chip and the word, never colour
 * alone). Two columns on a phone, up to six in a row from md.
 */
export function TotalsGrid({
  items,
  loading,
  label,
  className
}: {
  items: TotalItem[];
  loading?: boolean;
  /** accessible name of the group, e.g. "Totals for December 2026" */
  label: string;
  className?: string;
}) {
  return (
    <dl
      aria-label={label}
      className={cn(
        'grid grid-cols-3 gap-2 sm:gap-3 md:grid-cols-6',
        className
      )}
    >
      {items.map((it) => (
        <div
          key={it.key}
          className="min-w-0 rounded-xl border border-border bg-background px-3 py-2.5"
        >
          <dt className="flex items-start gap-1.5 text-xs font-medium text-secondary-fg">
            {it.icon && (
              <span
                aria-hidden
                className={cn(
                  'mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full',
                  TONE_CLASSES[it.tone ?? KIND_TONE[it.icon]]
                )}
              >
                <KindIcon kind={it.icon} size={11} />
              </span>
            )}
            <span className="line-clamp-2 min-w-0">{it.label}</span>
          </dt>
          <dd className="mt-1 text-xl font-semibold tabular-nums text-foreground">
            {loading ? <Skeleton className="h-6 w-10" /> : it.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
