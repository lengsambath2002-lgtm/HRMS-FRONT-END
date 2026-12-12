'use client';
/**
 * Loading placeholders shaped like the content that is coming, so the page does not jump when it
 * arrives. Use these instead of a centered spinner for anything that loads data (a list, a card, a
 * panel, a whole page). A spinner stays right for a button that is busy ("Saving…").
 *
 * - <ListSkeleton>      lists and tables (ResponsiveList, admin tables): cards on phones, rows from md up
 * - <PanelSkeleton>     a section or card whose content is loading (rows of icon + two lines)
 * - <StatCardsSkeleton> the number cards on Summary and the summary pages
 * - <CalendarSkeleton>  a month grid
 * - <FormSkeleton>      label + field pairs (dialogs and set-up forms)
 * - <DetailSkeleton>    a person or request: header with photo, then label/value lines
 * - <PageSkeleton>      a whole page by kind; <RouteSkeleton> picks the kind from the address
 */
import React from 'react';
import { usePathname } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { cn } from '@/lib/utils';

const CARD =
  'rounded-2xl border border-gray-100 bg-white dark:border-gray-800 dark:bg-gray-900';

/** Wrapper: tells screen readers something is loading; the shapes themselves are hidden from them. */
export function Loading({
  className,
  children
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  // The shapes are direct children, so the caller's layout classes (grid, space-y) apply to them.
  // The label goes last: it is positioned out of the flow and does not take part in the layout.
  return (
    <div role="status" aria-busy="true" className={className}>
      {children}
      <span className="sr-only">{t('list.loading')}</span>
    </div>
  );
}

/** A few text lines; the last one shorter, like a paragraph. */
export function SkeletonLines({
  lines = 3,
  className
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div className={cn('space-y-2', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          className={cn(
            'h-4',
            i === lines - 1 && lines > 1 ? 'w-3/5' : 'w-full'
          )}
        />
      ))}
    </div>
  );
}

/** Lists and tables: the same card shape ResponsiveList uses on phones, table rows from md up. */
export function ListSkeleton({
  rows = 5,
  columns = 5,
  className,
  bare
}: {
  rows?: number;
  columns?: number;
  className?: string;
  /** no frame around the desktop rows (the caller's table already has one) */
  bare?: boolean;
}) {
  return (
    <Loading className={className}>
      <ul className="space-y-2 md:hidden">
        {Array.from({ length: rows }).map((_, i) => (
          <li
            key={i}
            className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm dark:border-gray-800 dark:bg-gray-900"
          >
            <div className="flex items-start justify-between gap-3">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            <div className="mt-3 grid grid-cols-[4.5rem_1fr] gap-x-3 gap-y-2">
              <Skeleton className="h-3" />
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-3" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </li>
        ))}
      </ul>
      <div className={cn('hidden overflow-hidden md:block', !bare && CARD)}>
        <div className="flex gap-6 border-b border-gray-100 bg-gray-50/80 px-4 py-3.5 dark:border-gray-800 dark:bg-gray-800/40">
          {Array.from({ length: columns }).map((_, c) => (
            <Skeleton key={c} className="h-3 flex-1" />
          ))}
        </div>
        {Array.from({ length: rows }).map((_, r) => (
          <div
            key={r}
            className="flex items-center gap-6 border-b border-gray-50 px-4 py-4 last:border-0 dark:border-gray-800"
          >
            {Array.from({ length: columns }).map((_, c) => (
              <Skeleton
                key={c}
                className={cn(
                  'h-4 flex-1',
                  c === 0
                    ? ''
                    : (r + c) % 3 === 0
                    ? 'max-w-[40%]'
                    : 'max-w-[70%]'
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** A section whose content is loading: rows of icon + two lines (settings panels, side lists, cards). */
export function PanelSkeleton({
  rows = 3,
  className,
  bare
}: {
  rows?: number;
  className?: string;
  /** no card around it (the caller already draws one) */
  bare?: boolean;
}) {
  return (
    <Loading className={cn(!bare && CARD, !bare && 'p-4', className)}>
      <div className="space-y-4">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-10 w-10 flex-shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className={cn('h-4', i % 2 ? 'w-2/5' : 'w-3/5')} />
              <Skeleton className="h-3 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** Number cards: a label, a big number, a line under it. */
export function StatCardsSkeleton({
  count = 3,
  className
}: {
  count?: number;
  className?: string;
}) {
  return (
    <Loading
      className={cn('grid gap-4 sm:grid-cols-2 xl:grid-cols-3', className)}
    >
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={cn(CARD, 'space-y-3 p-5')}>
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-3 w-3/4" />
        </div>
      ))}
    </Loading>
  );
}

/** A month grid with its title and arrows. */
export function CalendarSkeleton({ className }: { className?: string }) {
  return (
    <Loading className={cn(CARD, 'p-4', className)}>
      <div className="mb-4 flex items-center justify-between">
        <Skeleton className="h-6 w-36" />
        <div className="flex gap-2">
          <Skeleton className="h-8 w-8 rounded-full" />
          <Skeleton className="h-8 w-8 rounded-full" />
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 7 }).map((_, i) => (
          <Skeleton key={`h${i}`} className="mx-auto mb-1 h-3 w-6" />
        ))}
        {Array.from({ length: 35 }).map((_, i) => (
          <Skeleton
            key={i}
            className="aspect-square w-full rounded-lg md:aspect-[4/3]"
          />
        ))}
      </div>
    </Loading>
  );
}

/** Label + field pairs, then the buttons. */
export function FormSkeleton({
  fields = 4,
  className,
  buttons = true
}: {
  fields?: number;
  className?: string;
  buttons?: boolean;
}) {
  return (
    <Loading className={cn('space-y-5', className)}>
      {Array.from({ length: fields }).map((_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-11 w-full rounded-xl" />
        </div>
      ))}
      {buttons && (
        <div className="flex justify-end gap-2 pt-1">
          <Skeleton className="h-10 w-24 rounded-xl" />
          <Skeleton className="h-10 w-28 rounded-xl" />
        </div>
      )}
    </Loading>
  );
}

/** A person or a request: photo and name, then label/value lines in a card. */
export function DetailSkeleton({
  lines = 6,
  className
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <Loading className={cn('space-y-4', className)}>
      <div className={cn(CARD, 'flex items-center gap-4 p-5')}>
        <Skeleton className="h-16 w-16 flex-shrink-0 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      </div>
      <div className={cn(CARD, 'grid gap-x-6 gap-y-4 p-5 sm:grid-cols-2')}>
        {Array.from({ length: lines }).map((_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className={cn('h-4', i % 3 ? 'w-2/3' : 'w-4/5')} />
          </div>
        ))}
      </div>
    </Loading>
  );
}

/** The Summary (home) page: today's check-in card, the leave and overtime cards, a list card. */
function HomeSkeleton() {
  return (
    <Loading className="space-y-4">
      <div className={cn(CARD, 'p-5')}>
        <Skeleton className="h-3 w-16" />
        <Skeleton className="mt-2 h-6 w-48" />
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div key={i} className={cn(CARD, 'space-y-3 p-5')}>
            <div className="flex items-center justify-between">
              <Skeleton className="h-6 w-40" />
              <Skeleton className="h-5 w-28" />
            </div>
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-28" />
            <Skeleton className="h-px w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ))}
      </div>
      <div className={cn(CARD, 'p-5')}>
        <Skeleton className="h-5 w-56" />
        <Skeleton className="mt-4 h-10 w-40 rounded-xl" />
        <div className="mt-4">
          <PanelSkeleton rows={3} bare />
        </div>
      </div>
    </Loading>
  );
}

/** Check in: the big button, then today's punches. */
function CheckInSkeleton() {
  return (
    <Loading className="mx-auto max-w-xl space-y-4">
      <div className={cn(CARD, 'flex flex-col items-center gap-4 p-6')}>
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-36 w-36 rounded-full" />
        <Skeleton className="h-4 w-56" />
      </div>
      <PanelSkeleton rows={2} />
    </Loading>
  );
}

/** Settings (phone): profile card, three sections of rows, Log out. */
function SettingsSkeleton() {
  const section = (rows: number) => (
    <div className="mt-6">
      <Skeleton className="mb-3 ml-1 h-4 w-24" />
      <div
        className={cn(CARD, 'divide-y divide-gray-100 dark:divide-gray-800')}
      >
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="flex min-h-[56px] items-center gap-3 px-4 py-2"
          >
            <Skeleton className="h-9 w-9 flex-shrink-0 rounded-xl" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-4" />
          </div>
        ))}
      </div>
    </div>
  );
  return (
    <Loading className="mx-auto w-full max-w-xl">
      <div className={cn(CARD, 'flex items-center gap-4 p-4')}>
        <Skeleton className="h-14 w-14 flex-shrink-0 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      </div>
      {section(2)}
      {section(2)}
      {section(2)}
      <Skeleton className="mt-6 h-[52px] w-full rounded-2xl" />
    </Loading>
  );
}

/** Sign-in and sign-up: logo, title, a few fields and the main button. */
function AuthSkeleton() {
  return (
    <Loading className="mx-auto w-full max-w-md space-y-6 px-6 py-10">
      <div className="flex flex-col items-center gap-3">
        <Skeleton className="h-12 w-12 rounded-2xl" />
        <Skeleton className="h-7 w-48" />
        <Skeleton className="h-4 w-64" />
      </div>
      <FormSkeleton fields={2} buttons={false} />
      <Skeleton className="h-12 w-full rounded-xl" />
      <Skeleton className="h-12 w-full rounded-xl" />
    </Loading>
  );
}

export type PageKind =
  | 'list'
  | 'home'
  | 'calendar'
  | 'checkin'
  | 'detail'
  | 'cards'
  | 'settings'
  | 'form'
  | 'auth';

/** A whole page of the given kind, with the page's usual padding. */
export function PageSkeleton({ kind = 'list' }: { kind?: PageKind }) {
  if (kind === 'auth') return <AuthSkeleton />;
  return (
    <div className="h-full overflow-hidden px-4 py-4 md:px-5 md:py-5">
      {kind === 'home' && <HomeSkeleton />}
      {kind === 'checkin' && <CheckInSkeleton />}
      {kind === 'settings' && <SettingsSkeleton />}
      {kind === 'detail' && <DetailSkeleton />}
      {kind === 'form' && <FormSkeleton fields={5} className="max-w-2xl" />}
      {kind === 'calendar' && <CalendarSkeleton />}
      {kind === 'cards' && <StatCardsSkeleton count={6} />}
      {kind === 'list' && (
        <>
          {/* filters / tabs row */}
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Skeleton className="h-9 w-24 rounded-full" />
            <Skeleton className="h-9 w-24 rounded-full" />
            <Skeleton className="h-9 w-24 rounded-full" />
            <Skeleton className="ml-auto hidden h-9 w-56 rounded-xl md:block" />
          </div>
          <ListSkeleton rows={6} />
        </>
      )}
    </div>
  );
}

/** The kind of page an address shows (for loading.tsx and the sign-in / roles checks). */
export function pageKindOf(pathname: string): PageKind {
  const p = pathname.replace(/\/+$/, '') || '/';
  if (p === '/') return 'home';
  if (p === '/account') return 'settings';
  if (p === '/checkin') return 'checkin';
  if (p === '/calendar' || p === '/summary/calendardep') return 'calendar';
  if (p === '/policies') return 'cards';
  if (
    p === '/signin' ||
    p.startsWith('/signin/') ||
    p.startsWith('/signup') ||
    p === '/setup' ||
    p === '/approval'
  )
    return 'auth';
  if (p === '/profile' || p.startsWith('/admin/ums/')) return 'detail';
  // a single item: /summary/leave/12, /admin/leavems/5/7, ...
  if (
    /^\/(summary|admin)\/[^/]+\/[^/]+/.test(p) &&
    !p.startsWith('/summary/details')
  )
    return 'detail';
  return 'list';
}

/** The skeleton of whatever page the address is. */
export function RouteSkeleton() {
  const pathname = usePathname() || '/';
  return <PageSkeleton kind={pageKindOf(pathname)} />;
}
