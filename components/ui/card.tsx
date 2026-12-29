/**
 * Card: the surface for every widget, panel and settings group (level 0: border, no shadow).
 *
 * How to use:
 *   <Card>
 *     <CardHeader><div><CardTitle>{t('x.title')}</CardTitle><CardDescription>…</CardDescription></div>
 *       {actions}</CardHeader>
 *     <CardContent>…</CardContent>
 *     <CardFooter className="justify-end"><Button>Save</Button></CardFooter>
 *   </Card>
 *
 * CardHeader is a row: put title + description in one <div> (it grows), actions after it.
 * `interactive`: hover shadow + `relative`, for the stretched-link pattern (the title is a Link or
 * button with `after:absolute after:inset-0`; inner buttons get `relative z-10`).
 * `tone`: default | soft (read-only info, e.g. balance above a form footer) | warning | danger.
 * CARD_CLASSES is exported for places that can't use the component (skeletons).
 */
import * as React from 'react';

import { cn } from '@/lib/utils';

export const CARD_CLASSES =
  'rounded-2xl border border-border bg-background text-foreground';

const TONE: Record<NonNullable<CardProps['tone']>, string> = {
  default: '',
  soft: 'border-transparent bg-gray-50 dark:bg-white/5',
  warning: 'border-amber-200 bg-warning-soft dark:border-amber-500/30',
  danger: 'border-red-200 bg-danger-soft dark:border-red-500/30'
};

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  tone?: 'default' | 'soft' | 'warning' | 'danger';
}

const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, interactive, tone = 'default', ...props }, ref) => (
    <div
      ref={ref}
      className={cn(
        CARD_CLASSES,
        TONE[tone],
        interactive &&
          'relative transition-shadow duration-150 focus-within:shadow-sm hover:shadow-sm',
        className
      )}
      {...props}
    />
  )
);
Card.displayName = 'Card';

const CardHeader = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      'flex items-start justify-between gap-3 p-4 pb-0 sm:p-5 sm:pb-0 [&>:only-child]:min-w-0 [&>:only-child]:flex-1',
      className
    )}
    {...props}
  />
));
CardHeader.displayName = 'CardHeader';

const CardTitle = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLHeadingElement>
>(({ className, ...props }, ref) => (
  <h3
    ref={ref}
    className={cn(
      'text-base font-semibold text-foreground sm:text-lg',
      className
    )}
    {...props}
  />
));
CardTitle.displayName = 'CardTitle';

const CardDescription = React.forwardRef<
  HTMLParagraphElement,
  React.HTMLAttributes<HTMLParagraphElement>
>(({ className, ...props }, ref) => (
  <p
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
));
CardDescription.displayName = 'CardDescription';

const CardContent = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn('p-4 sm:p-5', className)} {...props} />
));
CardContent.displayName = 'CardContent';

const CardFooter = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      'flex flex-wrap items-center gap-2 border-t border-border px-4 py-3 sm:px-5',
      className
    )}
    {...props}
  />
));
CardFooter.displayName = 'CardFooter';

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardDescription,
  CardContent
};
