/**
 * Button: the app's one button (docs/UI_REVIEW.md §3.5).
 *
 * How to use:
 *   <Button>Save</Button>                                   // primary, md (h-10)
 *   <Button variant="secondary" size="sm">Export</Button>
 *   <Button variant="danger" loading={busy}>Delete</Button>  // spinner + label, aria-busy, disabled
 *   <Button asChild><Link href="/requests">Open</Link></Button>
 *
 * Variants: primary (default) | secondary | ghost | danger | danger-outline | must | link.
 * Old names still work: default (= primary), destructive (= danger), outline (= secondary).
 * Sizes: sm (h-9, dense desktop toolbars) | md (default, h-10) | lg (h-12, auth / phone primary)
 * | icon (40x40; prefer IconButton, which requires a label). `default` size = md.
 * Labels wrap (Khmer), never truncate.
 */
import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const primary = 'bg-primary text-primary-foreground hover:bg-primary-hover';
const secondary =
  'border border-input bg-background text-foreground hover:bg-gray-50 dark:hover:bg-white/5';
const danger = 'bg-destructive text-destructive-foreground hover:bg-red-700';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-normal rounded-lg text-center text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 aria-busy:cursor-progress',
  {
    variants: {
      variant: {
        primary,
        secondary,
        ghost:
          'text-secondary-fg hover:bg-gray-100 hover:text-foreground dark:hover:bg-white/5',
        danger,
        'danger-outline':
          'border border-red-200 bg-background text-red-700 hover:bg-red-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-500/10',
        must: 'bg-rose-700 text-white hover:bg-rose-800',
        link: 'h-auto px-0 py-1 text-primary-text underline-offset-4 hover:underline',
        // aliases kept for existing callers
        default: primary,
        destructive: danger,
        outline: secondary
      },
      size: {
        sm: 'min-h-9 px-3 py-1.5',
        md: 'min-h-10 px-4 py-2',
        lg: 'min-h-12 px-5 py-2.5 text-base',
        icon: 'h-10 w-10 shrink-0 p-0',
        // alias kept for existing callers
        default: 'min-h-10 px-4 py-2'
      }
    },
    compoundVariants: [
      // a link-styled button keeps the text height
      {
        variant: 'link',
        size: ['sm', 'md', 'lg', 'default'],
        className: 'min-h-0 px-0'
      }
    ],
    defaultVariants: {
      variant: 'primary',
      size: 'md'
    }
  }
);

/** 16px spinner in the current text colour. */
export function ButtonSpinner({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      className={cn(
        'h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none',
        className
      )}
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="3"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Busy: shows a spinner before the label, keeps the label, sets aria-busy and disables. */
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      asChild = false,
      loading = false,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    const classes = cn(buttonVariants({ variant, size, className }));
    if (asChild) {
      return (
        <Slot className={classes} ref={ref} {...props}>
          {children}
        </Slot>
      );
    }
    return (
      <button
        className={classes}
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading && <ButtonSpinner />}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
