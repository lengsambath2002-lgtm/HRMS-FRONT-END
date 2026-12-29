'use client';
/**
 * Tabs (Radix: roles and arrow keys built in).
 *
 * How to use:
 *   <Tabs value={tab} onValueChange={setTab}>
 *     <TabsList variant="underline" aria-label={t('x.sections')}>
 *       <TabsTrigger value="a" count={3} countLabel={t('nav.waiting', { n: 3 })}>{t('x.a')}</TabsTrigger>
 *       <TabsTrigger value="b">{t('x.b')}</TabsTrigger>
 *     </TabsList>
 *     <TabsContent value="a">…</TabsContent>
 *   </Tabs>
 *
 * variant="underline": page level and dialog sections (full-width border, scrolls sideways on
 * phones). variant="segmented" (default, as before): 2-4 options inside a panel.
 * `count` shows a red CountBadge (red = needs action); use `countTone="neutral"` for plain totals.
 * Triggers wrap Khmer text (min-h-10).
 */
import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';

import { cn } from '@/lib/utils';

type Variant = 'underline' | 'segmented';
const VariantContext = React.createContext<Variant>('segmented');

const Tabs = TabsPrimitive.Root;

export interface TabsListProps
  extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> {
  variant?: Variant;
}

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  TabsListProps
>(({ className, variant = 'segmented', ...props }, ref) => (
  <VariantContext.Provider value={variant}>
    <TabsPrimitive.List
      ref={ref}
      className={cn(
        variant === 'underline'
          ? 'no-scrollbar flex w-full items-stretch gap-1 overflow-x-auto border-b border-border'
          : 'inline-flex min-h-10 items-center justify-center gap-1 rounded-lg bg-gray-100 p-1 text-secondary-fg dark:bg-white/5 sm:min-h-0',
        className
      )}
      {...props}
    />
  </VariantContext.Provider>
));
TabsList.displayName = TabsPrimitive.List.displayName;

export interface TabsTriggerProps
  extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> {
  /** number after the label */
  count?: number;
  /** screen-reader text for the count, e.g. t('nav.waiting', { n }) */
  countLabel?: string;
  /** danger (default): red, "needs action"; neutral: a plain total */
  countTone?: 'danger' | 'neutral';
}

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  TabsTriggerProps
>(
  (
    { className, children, count, countLabel, countTone = 'danger', ...props },
    ref
  ) => {
    const variant = React.useContext(VariantContext);
    const triggerRef = React.useRef<HTMLButtonElement | null>(null);
    // keep the active underline tab in view when the row scrolls sideways
    React.useEffect(() => {
      const el = triggerRef.current;
      if (variant !== 'underline' || !el) return;
      const obs = new MutationObserver(() => {
        if (el.dataset.state === 'active')
          el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      });
      obs.observe(el, { attributes: true, attributeFilter: ['data-state'] });
      return () => obs.disconnect();
    }, [variant]);
    return (
      <TabsPrimitive.Trigger
        ref={(node) => {
          triggerRef.current = node;
          if (typeof ref === 'function') ref(node);
          else if (ref) ref.current = node;
        }}
        className={cn(
          'inline-flex items-center justify-center gap-1.5 whitespace-normal text-center text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50',
          variant === 'underline'
            ? 'relative min-h-10 shrink-0 px-3 py-2 text-secondary-fg after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent hover:text-foreground data-[state=active]:font-semibold data-[state=active]:text-primary-text data-[state=active]:after:bg-primary'
            : 'min-h-8 rounded-md px-3 py-1 hover:text-foreground data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm',
          className
        )}
        {...props}
      >
        {children}
        {count !== undefined && count > 0 && (
          <span
            className={cn(
              'inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums',
              countTone === 'danger'
                ? 'bg-destructive text-white'
                : 'bg-gray-200 text-secondary-fg dark:bg-white/10'
            )}
          >
            <span aria-hidden={countLabel ? true : undefined}>
              {count > 99 ? '99+' : count}
            </span>
            {countLabel && <span className="sr-only">{countLabel}</span>}
          </span>
        )}
      </TabsPrimitive.Trigger>
    );
  }
);
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      'mt-4 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
      className
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;

export { Tabs, TabsList, TabsTrigger, TabsContent };
