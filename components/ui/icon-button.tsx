'use client';
/**
 * IconButton: a button with only an icon. The `label` is required: it becomes the aria-label and
 * the tooltip (desktop, on hover and keyboard focus).
 *
 * How to use:
 *   <IconButton label={t('common.edit')} icon={<Edit2 size={18} color="currentColor" />} onClick={...} />
 *   <IconButton label={t('common.delete')} variant="danger" icon={<Trash size={18} color="currentColor" />} />
 *   <IconButton label={t('ui.pin')} pressed={pinned} icon={...} />   // toggle: aria-pressed
 *
 * Sizes: md (default) 40x40; sm 32x32 visual with a larger hit area (dense desktop tables only).
 * Variants: ghost (default) | secondary | danger.
 * Set `tooltip={false}` when a visible text already says the same thing.
 */
import * as React from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface IconButtonProps
  extends Omit<ButtonProps, 'variant' | 'size' | 'children' | 'aria-label'> {
  /** Accessible name and tooltip text (from t()). */
  label: string;
  icon: React.ReactNode;
  variant?: 'ghost' | 'secondary' | 'danger';
  size?: 'md' | 'sm';
  /** Toggle state: sets aria-pressed and the selected look. */
  pressed?: boolean;
  /** Show the tooltip on hover / focus (default true). */
  tooltip?: boolean;
  tooltipSide?: 'top' | 'right' | 'bottom' | 'left';
}

const VARIANT: Record<NonNullable<IconButtonProps['variant']>, string> = {
  ghost:
    'text-secondary-fg hover:bg-gray-100 hover:text-foreground dark:hover:bg-white/5',
  secondary:
    'border border-input bg-background text-secondary-fg hover:bg-gray-50 hover:text-foreground dark:hover:bg-white/5',
  danger:
    'text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-500/10'
};

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(
  (
    {
      label,
      icon,
      variant = 'ghost',
      size = 'md',
      pressed,
      tooltip = true,
      tooltipSide = 'top',
      className,
      type = 'button',
      ...props
    },
    ref
  ) => {
    const button = (
      <Button
        ref={ref}
        type={type}
        size="icon"
        variant="ghost"
        aria-label={label}
        aria-pressed={pressed}
        className={cn(
          'relative',
          VARIANT[variant],
          pressed && 'bg-primary-soft text-primary-text hover:bg-primary-soft',
          size === 'sm' &&
            'h-8 w-8 after:absolute after:-inset-1 after:content-[""]',
          className
        )}
        {...props}
      >
        <span aria-hidden className="flex items-center justify-center">
          {icon}
        </span>
      </Button>
    );
    if (!tooltip) return button;
    return (
      <TooltipProvider delayDuration={300}>
        <Tooltip>
          <TooltipTrigger asChild>{button}</TooltipTrigger>
          <TooltipContent side={tooltipSide}>{label}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }
);
IconButton.displayName = 'IconButton';

export default IconButton;
