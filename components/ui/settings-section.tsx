'use client';
/**
 * SettingsSection + SettingsRow: grouped setting rows (the phone /account page, profile).
 *
 * How to use:
 *   <SettingsSection title={t('account.preferences')}>
 *     <SettingsRow icon={<Global size={20} color="currentColor" />} label={t('common.language')}
 *       value="English" href="/account/language" />
 *     <SettingsRow icon={…} label={t('common.theme')} control={<ThemeSwitcher />} />
 *     <SettingsRow icon={…} label={t('ui.logout')} onClick={logout} tone="danger" />
 *   </SettingsSection>
 *
 * A row is a Link (href), a button (onClick) or plain (control on the right). Rows are min-h-12
 * with a divider; a chevron shows on links and buttons.
 */
import * as React from 'react';
import Link from 'next/link';
import { ArrowRight2 } from 'iconsax-react';
import { cn } from '@/lib/utils';
import { CARD_CLASSES } from '@/components/ui/card';

export function SettingsSection({
  title,
  children,
  className
}: {
  title?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const id = React.useId();
  return (
    <section
      aria-labelledby={title ? id : undefined}
      className={cn('space-y-2', className)}
    >
      {title && (
        <h2
          id={id}
          className="px-1 text-xs font-semibold text-muted-foreground"
        >
          {title}
        </h2>
      )}
      <div
        className={cn(
          CARD_CLASSES,
          'divide-y divide-border overflow-hidden [&>*:first-child]:rounded-t-2xl [&>*:last-child]:rounded-b-2xl'
        )}
      >
        {children}
      </div>
    </section>
  );
}

export interface SettingsRowProps {
  label: React.ReactNode;
  icon?: React.ReactNode;
  /** text on the right (current value) */
  value?: React.ReactNode;
  /** a control on the right (Switch, select); the row itself is then not clickable */
  control?: React.ReactNode;
  /** secondary line under the label */
  description?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  tone?: 'default' | 'danger';
  className?: string;
}

export function SettingsRow({
  label,
  icon,
  value,
  control,
  description,
  href,
  onClick,
  tone = 'default',
  className
}: SettingsRowProps) {
  const clickable = !!href || !!onClick;
  const body = (
    <>
      {icon && (
        <span
          aria-hidden
          className={cn(
            'flex h-5 w-5 shrink-0 items-center justify-center',
            tone === 'danger'
              ? 'text-red-600 dark:text-red-400'
              : 'text-secondary-fg'
          )}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-sm font-medium',
            tone === 'danger'
              ? 'text-red-700 dark:text-red-300'
              : 'text-foreground'
          )}
        >
          {label}
        </span>
        {description && (
          <span className="block text-xs text-muted-foreground">
            {description}
          </span>
        )}
      </span>
      {value !== undefined && (
        <span className="max-w-[50%] break-words text-right text-sm text-muted-foreground">
          {value}
        </span>
      )}
      {control && <span className="shrink-0">{control}</span>}
      {clickable && (
        <ArrowRight2
          size={16}
          color="currentColor"
          aria-hidden
          className="shrink-0 text-gray-400"
        />
      )}
    </>
  );
  const rowCls = cn(
    'flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left',
    clickable &&
      'transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:hover:bg-white/5',
    className
  );
  if (href)
    return (
      <Link href={href} className={rowCls}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={rowCls}>
        {body}
      </button>
    );
  return <div className={rowCls}>{body}</div>;
}

export default SettingsSection;
