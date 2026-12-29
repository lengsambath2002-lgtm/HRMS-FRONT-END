'use client';
/**
 * SectionNav: level-1 navigation of the Settings page (docs/UI_REVIEW.md §4.5).
 *
 * How to use:
 *   <SectionNav label={t('settings.title')} current={tab} onSelect={go}
 *     groups={[{ key: 'company', label: t('settings.group.company'), items: [
 *       { key: 'company', icon: Building4, label: t('settings.tab.company'), hint: t('settings.tabHint.company') }
 *     ] }]} />
 *
 * From 2xl up: a vertical list (w-60) grouped under small headings; each item shows a label and a
 * wrapping 1-line hint. Below 2xl: a row above the content that wraps from md up (so no section is
 * hidden off the edge at 1024px with the sidebar open) and scrolls sideways on narrow screens.
 * The open item has aria-current="page".
 */
import React, { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

export type SectionNavItem = {
  key: string;
  icon: React.ComponentType<any>;
  label: string;
  hint?: string;
};

export type SectionNavGroup = {
  key: string;
  label: string;
  items: SectionNavItem[];
};

export default function SectionNav({
  label,
  groups,
  current,
  onSelect,
  className
}: {
  label: string;
  groups: SectionNavGroup[];
  current: string;
  onSelect: (key: string) => void;
  className?: string;
}) {
  // In the scrolling row, keep the open section in view (it may be off-screen after a link or reload)
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [current, groups.length]);

  return (
    <nav
      ref={ref}
      aria-label={label}
      className={cn(
        'no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:flex-wrap md:overflow-visible',
        '2xl:mx-0 2xl:w-60 2xl:shrink-0 2xl:flex-col 2xl:flex-nowrap 2xl:gap-5 2xl:px-0 2xl:pb-0',
        className
      )}
    >
      {groups.map((g, i) => (
        <div
          key={g.key}
          role="group"
          aria-label={g.label}
          className={cn(
            'flex shrink-0 gap-2 md:flex-wrap 2xl:flex-col 2xl:flex-nowrap 2xl:gap-1',
            i > 0 && 'border-l border-border pl-2 2xl:border-l-0 2xl:pl-0'
          )}
        >
          <p
            aria-hidden
            className="hidden px-3 pb-1 text-xs font-semibold uppercase text-muted-foreground 2xl:block"
          >
            {g.label}
          </p>
          {g.items.map(({ key, icon: Icon, label: itemLabel, hint }) => {
            const on = key === current;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelect(key)}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'flex min-h-10 shrink-0 items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors duration-150',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                  '2xl:w-full 2xl:items-start',
                  on
                    ? 'bg-primary-soft text-primary-text'
                    : 'text-secondary-fg hover:bg-gray-100 hover:text-foreground dark:hover:bg-white/5'
                )}
              >
                <Icon
                  size={20}
                  color="currentColor"
                  variant={on ? 'Bold' : 'Linear'}
                  aria-hidden
                  className="shrink-0 2xl:mt-0.5"
                />
                <span className="min-w-0">
                  <span
                    className={cn(
                      'block text-sm',
                      on ? 'font-semibold' : 'font-medium'
                    )}
                  >
                    {itemLabel}
                  </span>
                  {hint && (
                    <span className="hidden text-xs font-normal text-muted-foreground 2xl:block">
                      {hint}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
