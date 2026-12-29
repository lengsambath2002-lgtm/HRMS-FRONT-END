'use client';
/**
 * Badge: a small rounded chip with a soft tone (status, kind, "Off", "Built in").
 * CountBadge: the red number for waiting work (nav, tabs, bell). UnreadDot: the indigo "new" dot.
 * StatusPill: login / company status (moved here from components/management/PageHeader.tsx,
 * which re-exports it).
 *
 * How to use:
 *   <Badge tone="success">{t('list.status.ACCEPTED')}</Badge>
 *   <Badge tone={statusTone('request', s)} dot>{label}</Badge>
 *   <CountBadge count={n} label={t('nav.waiting', { n })} />
 *   <UnreadDot label={t('ui.unread')} />
 *
 * Status is never colour only: a Badge always has text.
 */
import * as React from 'react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import {
  type Tone,
  TONE_CLASSES,
  TONE_DOT,
  isKnownStatus,
  statusTone
} from '@/lib/ui/status';

export type { Tone };

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  /** 6px dot before the label */
  dot?: boolean;
  /** icon before the label (iconsax with color="currentColor", size 12-14) */
  icon?: React.ReactNode;
  /** keep the badge on one line (table cells); default lets Khmer wrap */
  nowrap?: boolean;
}

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  (
    { tone = 'neutral', dot, icon, nowrap, className, children, ...props },
    ref
  ) => (
    <span
      ref={ref}
      className={cn(
        'inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
        nowrap ? 'whitespace-nowrap' : 'whitespace-normal',
        TONE_CLASSES[tone],
        className
      )}
      {...props}
    >
      {dot && (
        <span
          aria-hidden
          className={cn('h-1.5 w-1.5 shrink-0 rounded-full', TONE_DOT[tone])}
        />
      )}
      {icon && (
        <span aria-hidden className="flex shrink-0">
          {icon}
        </span>
      )}
      {children}
    </span>
  )
);
Badge.displayName = 'Badge';

/** Red count for waiting work. `label` is read by screen readers instead of the bare number. */
export function CountBadge({
  count,
  label,
  max = 99,
  className,
  ...rest
}: {
  count: number;
  label?: string;
  max?: number;
  className?: string;
} & Omit<React.HTMLAttributes<HTMLSpanElement>, 'children'>) {
  if (!count) return null;
  return (
    <span
      {...rest}
      className={cn(
        'inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-destructive px-1.5 text-[11px] font-semibold tabular-nums text-white',
        className
      )}
    >
      <span aria-hidden={label ? true : undefined}>
        {count > max ? `${max}+` : count}
      </span>
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

/** Indigo "new / unread" dot with screen-reader text. */
export function UnreadDot({
  label,
  className
}: {
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-2 w-2 shrink-0 rounded-full bg-primary',
        className
      )}
    >
      {label && <span className="sr-only">{label}</span>}
    </span>
  );
}

/** Login status (emp.loginStatus.*) or company status (plat.status.*) as a Badge. */
export function StatusPill({
  status,
  kind = 'login'
}: {
  status: string;
  kind?: 'login' | 'company';
}) {
  const { t } = useI18n();
  const ns = kind === 'company' ? 'plat.status' : 'emp.loginStatus';
  const key = `${ns}.${status}`;
  const text = t(key);
  // statuses without a key (e.g. a new server value) show as they come
  const label = text === key ? status : text;
  return (
    <Badge
      nowrap
      tone={isKnownStatus(kind, status) ? statusTone(kind, status) : 'neutral'}
    >
      {label}
    </Badge>
  );
}

export default Badge;
