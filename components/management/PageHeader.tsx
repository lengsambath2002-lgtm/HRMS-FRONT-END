'use client';
/**
 * PageHeader: title row of a page (icon tile, h1, subtitle, actions). Same props as before plus
 * optional `back`, `meta`, `breadcrumbs` and `moreActions`.
 *
 * How to use:
 *   <PageHeader
 *     icon={<People size={22} color="currentColor" />}     // the tile colours it (text-primary)
 *     title={t('nav.employees')} subtitle={t('emp.subtitle')}
 *     back={{ href: '/admin/attms', label: t('nav.attms') }}   // detail pages
 *     meta={<StatusPill kind="company" status={c.status} />}
 *     actions={<Button>{t('emp.add')}</Button>}
 *     moreActions={[{ label: t('review.export'), onPress: exportXlsx }]}
 *   />
 *
 * Phones: the title goes to the top bar (usePageTitle) and `back` becomes the top bar's back
 * button; the page shows subtitle, meta and actions, and `moreActions` collapse into a ⋯ menu.
 * Desktop: `moreActions` show as secondary buttons after `actions`.
 */
import React, { useContext, useEffect } from 'react';
import Link from 'next/link';
import { ArrowLeft, More } from 'iconsax-react';
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger
} from '@nextui-org/react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { usePageTitle } from '@/hooks/usePageTitle';
import { usePhone } from '@/lib/device';
import { cn } from '@/lib/utils';
import BreadCrumb from '@/components/breadcrumb';
import { Button } from '@/components/ui/button';
import { PageShellContext } from '@/components/layout/PageShell';
import { usePageBack } from '@/components/layout/pageBack';

export { StatusPill } from '@/components/ui/badge';

export type PageHeaderAction = {
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
};

export interface PageHeaderProps {
  icon?: React.ReactNode;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  /** link above the title (detail pages); the phone top bar shows it as a back button */
  back?: { href: string; label: string };
  /** badges or a reason under the title */
  meta?: React.ReactNode;
  /** breadcrumb trail above the title (desktop) */
  breadcrumbs?: { title: string; link: string }[];
  /** extra actions: secondary buttons on desktop, a ⋯ menu on phones */
  moreActions?: PageHeaderAction[];
  className?: string;
}

function MoreMenu({ actions }: { actions: PageHeaderAction[] }) {
  const { t } = useI18n();
  return (
    <Dropdown placement="bottom-end">
      <DropdownTrigger>
        <button
          type="button"
          aria-label={t('list.moreActions')}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-input bg-background text-secondary-fg hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
        >
          <More size={18} color="currentColor" />
        </button>
      </DropdownTrigger>
      <DropdownMenu
        aria-label={t('list.moreActions')}
        disabledKeys={actions.flatMap((a, i) =>
          a.disabled ? [String(i)] : []
        )}
        onAction={(k) => actions[Number(k)]?.onPress()}
      >
        {actions.map((a, i) => (
          <DropdownItem
            key={String(i)}
            color={a.danger ? 'danger' : 'default'}
            className={a.danger ? 'text-danger' : ''}
          >
            {a.label}
          </DropdownItem>
        ))}
      </DropdownMenu>
    </Dropdown>
  );
}

/** Title row used by the pages (employees, roles, companies, …). */
export default function PageHeader({
  icon,
  title,
  subtitle,
  actions,
  back,
  meta,
  breadcrumbs,
  moreActions,
  className
}: PageHeaderProps) {
  // The phone top bar shows the page title, so the page itself does not repeat it there.
  const setTitle = usePageTitle((s) => s.setTitle);
  useEffect(() => {
    setTitle(title);
    return () => setTitle(null);
  }, [title, setTitle]);
  const setBack = usePageBack((s) => s.setBack);
  const backHref = back?.href;
  const backLabel = back?.label;
  useEffect(() => {
    setBack(
      backHref && backLabel ? { href: backHref, label: backLabel } : null
    );
    return () => setBack(null);
  }, [backHref, backLabel, setBack]);
  const phone = usePhone();
  const inShell = useContext(PageShellContext);
  const more = moreActions?.length ? moreActions : null;

  if (phone) {
    if (!subtitle && !actions && !meta && !more) return null;
    return (
      <div className={cn('flex flex-col gap-3', !inShell && 'mb-4', className)}>
        {meta && (
          <div className="flex flex-wrap items-center gap-2">{meta}</div>
        )}
        {subtitle && (
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        )}
        {(actions || more) && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {actions}
            {more && <MoreMenu actions={more} />}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={cn(!inShell && 'mb-5', className)}>
      {breadcrumbs?.length ? (
        <BreadCrumb items={breadcrumbs} className="mb-2" />
      ) : null}
      {back && (
        <Link
          href={back.href}
          className="mb-2 inline-flex items-center gap-1.5 rounded py-1 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft size={16} color="currentColor" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {icon && (
            <div
              aria-hidden
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary [&_svg]:text-current"
            >
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="break-words text-xl font-bold text-foreground">
              {title}
            </h1>
            {subtitle && (
              <p className="text-sm text-muted-foreground">{subtitle}</p>
            )}
            {meta && (
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {meta}
              </div>
            )}
          </div>
        </div>
        {(actions || more) && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {actions}
            {more?.map((a) => (
              <Button
                key={a.label}
                variant={a.danger ? 'danger-outline' : 'secondary'}
                disabled={a.disabled}
                onClick={a.onPress}
              >
                {a.label}
              </Button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
