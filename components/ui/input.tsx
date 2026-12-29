/**
 * Input: plain text field (h-10, rounded-lg, gray-300 border, visible focus ring, red when
 * aria-invalid). 16px text on phones so iOS does not zoom, 14px from sm up.
 *
 * How to use: always with a visible label, best through FormField:
 *   <FormField label={t('x.name')} error={err}><Input value={v} onChange={...} /></FormField>
 * NextUI <Input> is still fine (variant="bordered" labelPlacement="outside"); it follows the theme.
 * INPUT_CLASSES is exported for native controls that must look the same (NativeSelect, triggers).
 */
import * as React from 'react';

import { cn } from '@/lib/utils';

export const INPUT_CLASSES =
  'flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-red-600 aria-[invalid=true]:ring-red-600/20 sm:text-sm';

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          INPUT_CLASSES,
          'file:border-0 file:bg-transparent file:text-sm file:font-medium',
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = 'Input';

export { Input };
