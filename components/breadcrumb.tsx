'use client';
/**
 * BreadCrumb: where this page sits ("Team attendance › Sok Dara"). Same props as before.
 *
 *   <BreadCrumb items={[{ title: t('nav.attms'), link: '/admin/attms' }, { title: name, link: '' }]} />
 *
 * A <nav> with an ordered list; the last item is the current page (aria-current, not a link).
 * PageHeader takes the same items through its `breadcrumbs` prop.
 */
import { cn } from '@/lib/utils';
import { ArrowRight2 } from 'iconsax-react';
import Link from 'next/link';
import React from 'react';
import { useI18n } from '@/lib/i18n/LanguageProvider';

type BreadCrumbType = {
  title: string;
  link: string;
};

type BreadCrumbPropsType = {
  root?: BreadCrumbType;
  items: BreadCrumbType[];
  className?: string;
};

export default function BreadCrumb({
  root,
  items,
  className
}: BreadCrumbPropsType) {
  const { t } = useI18n();
  const getLink = (title: string, defaultLink: string) => {
    // If the defaultLink contains query parameters, use it as-is
    if (defaultLink.includes('?')) {
      return defaultLink;
    }

    if (title === 'Attendance Management') {
      return '/admin/attms';
    }
    if (title === 'Leave Management') {
      return '/admin/requests?doc=leave';
    }
    return defaultLink;
  };
  const all = [...(root ? [root] : []), ...(items ?? [])];

  return (
    <nav aria-label={t('ui.breadcrumb')} className={cn('mb-4', className)}>
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        {all.map((item, index) => {
          const current = index === all.length - 1;
          return (
            <li
              key={`${item.title}-${index}`}
              className="flex min-w-0 items-center gap-1"
            >
              {index > 0 && (
                <ArrowRight2
                  size={14}
                  color="currentColor"
                  aria-hidden
                  className="shrink-0"
                />
              )}
              {current ? (
                <span
                  aria-current="page"
                  className="break-words font-medium text-foreground"
                >
                  {item.title}
                </span>
              ) : (
                <Link
                  href={getLink(item.title, item.link)}
                  className="break-words rounded py-1 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {item.title}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
