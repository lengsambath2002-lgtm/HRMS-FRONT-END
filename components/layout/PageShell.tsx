'use client';
/**
 * PageShell: the one page wrapper inside the app shell (scrolls, canvas background, page padding,
 * section spacing, max width).
 *
 * How to use:
 *   <PageShell width="full">            // lists, board, calendar, dashboard
 *     <PageHeader … />
 *     …sections…
 *   </PageShell>
 *
 * width: full (no max) | wide (max-w-6xl: settings, detail pages) | form (max-w-3xl: check-in,
 * profile, forms) | narrow (max-w-xl: account).
 * bottomBar: true while a sticky action bar (bulk bar) is shown, so the last row is not hidden.
 * Padding: px-4 py-4 on phones, sm:px-6 sm:py-6, lg:px-8; sections space-y-4 / sm:space-y-6.
 */
import * as React from 'react';
import { cn } from '@/lib/utils';

/** True inside a PageShell: PageHeader then leaves the spacing to the shell. */
export const PageShellContext = React.createContext(false);

const WIDTH = {
  full: '',
  wide: 'max-w-6xl',
  form: 'max-w-3xl',
  narrow: 'max-w-xl'
} as const;

export interface PageShellProps {
  width?: keyof typeof WIDTH;
  bottomBar?: boolean;
  className?: string;
  /** classes for the outer scroll container */
  outerClassName?: string;
  children: React.ReactNode;
  /** element for the inner wrapper (default div) */
  as?: 'div' | 'section' | 'article';
}

export default function PageShell({
  width = 'full',
  bottomBar,
  className,
  outerClassName,
  children,
  as: Tag = 'div'
}: PageShellProps) {
  return (
    <div className={cn('h-full overflow-y-auto bg-canvas', outerClassName)}>
      <Tag
        className={cn(
          'mx-auto w-full space-y-4 px-4 py-4 sm:space-y-6 sm:px-6 sm:py-6 lg:px-8',
          WIDTH[width],
          bottomBar && 'pb-24 sm:pb-24',
          className
        )}
      >
        <PageShellContext.Provider value={true}>
          {children}
        </PageShellContext.Provider>
      </Tag>
    </div>
  );
}

export { PageShell };
