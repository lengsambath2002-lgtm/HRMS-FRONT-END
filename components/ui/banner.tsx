'use client';
/**
 * Banner: a soft-tone message at the top of a page or panel ("needs your confirmation",
 * "missing people", "moved to Organization", setup hints).
 *
 * How to use:
 *   <Banner tone="warning" title={t('lbal.missingTitle')} action={<Button size="sm">…</Button>}>
 *     {t('lbal.missingBody')}
 *   </Banner>
 *
 * tone: info (default) | warning | danger | success | must. A default icon per tone is shown;
 * pass `icon` to replace it or `icon={null}` for none. Danger banners get role="alert",
 * the others role="status".
 */
import * as React from 'react';
import { Danger, InfoCircle, TickCircle, Warning2 } from 'iconsax-react';
import { cn } from '@/lib/utils';

type BannerTone = 'info' | 'warning' | 'danger' | 'success' | 'must';

const TONE: Record<BannerTone, string> = {
  info: 'bg-info-soft text-info-text border-sky-200 dark:border-sky-500/30',
  warning:
    'bg-warning-soft text-warning-text border-amber-200 dark:border-amber-500/30',
  danger:
    'bg-danger-soft text-danger-text border-red-200 dark:border-red-500/30',
  success:
    'bg-success-soft text-success-text border-emerald-200 dark:border-emerald-500/30',
  must: 'bg-must-soft text-must-text border-rose-200 dark:border-rose-500/30'
};

const ICON: Record<BannerTone, React.ReactNode> = {
  info: <InfoCircle size={20} color="currentColor" />,
  warning: <Warning2 size={20} color="currentColor" />,
  danger: <Danger size={20} color="currentColor" />,
  success: <TickCircle size={20} color="currentColor" />,
  must: <Danger size={20} color="currentColor" />
};

export interface BannerProps {
  tone?: BannerTone;
  icon?: React.ReactNode | null;
  title?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function Banner({
  tone = 'info',
  icon,
  title,
  children,
  action,
  className
}: BannerProps) {
  const shownIcon = icon === undefined ? ICON[tone] : icon;
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={cn(
        'flex flex-wrap items-start gap-3 rounded-2xl border p-4',
        TONE[tone],
        className
      )}
    >
      {shownIcon && (
        <span aria-hidden className="mt-0.5 flex shrink-0">
          {shownIcon}
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="break-words">{children}</div>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export default Banner;
