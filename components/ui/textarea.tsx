/**
 * Textarea: same look as Input, min-h-24. Use inside FormField for the label and error.
 */
import * as React from 'react';

import { cn } from '@/lib/utils';
import { INPUT_CLASSES } from '@/components/ui/input';

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={cn(INPUT_CLASSES, 'h-auto min-h-24 py-2', className)}
        ref={ref}
        {...props}
      />
    );
  }
);
Textarea.displayName = 'Textarea';

export { Textarea };
