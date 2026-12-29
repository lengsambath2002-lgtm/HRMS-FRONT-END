'use client';
/**
 * Dialog (Radix): centred window on computers, bottom sheet on phones (<640px).
 *
 * How to use:
 *   <Dialog open={open} onOpenChange={setOpen}>
 *     <DialogContent size="md">
 *       <DialogHeader>
 *         <DialogTitle>{t('x.title')}</DialogTitle>
 *         <DialogDescription>{t('x.hint')}</DialogDescription>
 *       </DialogHeader>
 *       <DialogBody>…fields…</DialogBody>             // scrolls; header and footer stay
 *       <DialogFooter>
 *         <Button variant="secondary" onClick={close}>{t('common.cancel')}</Button>
 *         <Button loading={busy}>{t('common.save')}</Button>
 *       </DialogFooter>
 *     </DialogContent>
 *   </Dialog>
 *
 * size: sm 400px | md 560px (default) | lg 720px | xl 960px. Max height 85dvh (92dvh on phones).
 * The close button (40px, labelled common.close, visible focus ring) is always there.
 * Radix traps focus, closes on Escape and returns focus to the trigger.
 * DialogContent itself has no padding: the parts carry it (old callers that pass p-6 keep working).
 */
import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Cross2Icon } from '@radix-ui/react-icons';

import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'fixed inset-0 z-overlay bg-black/40 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const SIZES = {
  sm: 'sm:max-w-[400px]',
  md: 'sm:max-w-[560px]',
  lg: 'sm:max-w-[720px]',
  xl: 'sm:max-w-[960px]'
} as const;

/** The 40px close button used by Dialog and Sheet. */
export function CloseButton({
  className,
  label
}: {
  className?: string;
  label?: string;
}) {
  const { t } = useI18n();
  return (
    <DialogPrimitive.Close
      className={cn(
        'absolute right-2 top-2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-lg text-secondary-fg transition-colors hover:bg-gray-100 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none dark:hover:bg-white/5',
        className
      )}
    >
      <Cross2Icon className="h-5 w-5" aria-hidden />
      <span className="sr-only">{label ?? t('common.close')}</span>
    </DialogPrimitive.Close>
  );
}

export interface DialogContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  size?: keyof typeof SIZES;
  /** classes for the close button (e.g. a light icon on a dark image viewer) */
  closeClassName?: string;
}

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(({ className, children, size = 'md', closeClassName, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        // phone: bottom sheet
        'fixed inset-x-0 bottom-0 z-dialog flex max-h-[92dvh] w-full max-w-none flex-col overflow-y-auto rounded-t-2xl border border-b-0 bg-background text-foreground shadow-xl duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom',
        // sm and up: centred window
        'sm:bottom-auto sm:left-1/2 sm:right-auto sm:top-1/2 sm:max-h-[85dvh] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border-b sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95 sm:data-[state=closed]:slide-out-to-left-1/2 sm:data-[state=closed]:slide-out-to-top-[48%] sm:data-[state=open]:slide-in-from-left-1/2 sm:data-[state=open]:slide-in-from-top-[48%]',
        SIZES[size],
        className
      )}
      {...props}
    >
      {children}
      <CloseButton className={closeClassName} />
    </DialogPrimitive.Content>
  </DialogPortal>
));
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'flex shrink-0 flex-col space-y-1.5 px-4 pb-2 pt-4 text-left sm:px-6 sm:pt-5',
      className
    )}
    {...props}
  />
);
DialogHeader.displayName = 'DialogHeader';

/** Scrolling middle part of a dialog; header and footer stay in view. */
const DialogBody = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'min-h-0 flex-1 overflow-y-auto px-4 py-2 sm:px-6',
      className
    )}
    {...props}
  />
);
DialogBody.displayName = 'DialogBody';

const DialogFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'flex shrink-0 flex-col-reverse gap-2 border-t border-border px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:px-6 sm:pb-3 [&>*]:w-full sm:[&>*]:w-auto',
      className
    )}
    {...props}
  />
);
DialogFooter.displayName = 'DialogFooter';

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('pr-10 text-lg font-semibold text-foreground', className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogBody,
  DialogFooter,
  DialogTitle,
  DialogDescription
};
