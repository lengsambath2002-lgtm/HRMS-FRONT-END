'use client';
/**
 * CodeInput: the 6-digit code of the public pages (sign-in code, email verification, company sign-up).
 *
 * It looks like six boxes but is ONE real <input autocomplete="one-time-code">, laid over the boxes
 * with transparent text. So the phone keyboard shows digits, iOS / Android offer the code from the
 * email, paste works, a screen reader reads one field, and tests can fill it like any input.
 *
 * How to use:
 *   <CodeInput label={t('signin.codeLabel')} value={code} onChange={setCode}
 *     onComplete={(c) => verify(c)} errorMessage={err} />
 *
 * Only digits are kept, up to `length` (default 6). `onComplete` fires once the code is full.
 */
import * as React from 'react';
import { cn } from '@/lib/utils';

export interface CodeInputProps {
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  label: string;
  /** keep the label for screen readers only */
  hideLabel?: boolean;
  length?: number;
  /** text under the boxes (e.g. "Checking the code…") */
  description?: React.ReactNode;
  /** red boxes and this message under them */
  errorMessage?: React.ReactNode;
  /** green boxes (code accepted) */
  isSuccess?: boolean;
  isDisabled?: boolean;
  autoFocus?: boolean;
  name?: string;
  className?: string;
  /** centre the label and the help text (dialogs) */
  centered?: boolean;
}

export const CodeInput = React.forwardRef<HTMLInputElement, CodeInputProps>(
  function CodeInput(
    {
      value,
      onChange,
      onComplete,
      label,
      hideLabel,
      length = 6,
      description,
      errorMessage,
      isSuccess,
      isDisabled,
      autoFocus,
      name,
      className,
      centered
    },
    ref
  ) {
    const id = React.useId();
    const helpId = `${id}-help`;
    const [focused, setFocused] = React.useState(false);
    const invalid = !!errorMessage;
    const digits = value.split('');
    // the box that the next digit goes into (the last one once the code is full)
    const active = Math.min(value.length, length - 1);

    return (
      <div className={cn('flex flex-col gap-2', className)}>
        <label
          htmlFor={id}
          className={cn(
            'text-sm font-medium text-foreground',
            centered && 'text-center',
            hideLabel && 'sr-only'
          )}
        >
          {label}
        </label>
        <div className="relative mx-auto w-full max-w-[22rem]">
          <div aria-hidden className="grid grid-cols-6 gap-2 sm:gap-2.5">
            {Array.from({ length }, (_, i) => {
              const filled = !!digits[i];
              const isActive = focused && i === active && !isDisabled;
              return (
                <div
                  key={i}
                  className={cn(
                    'flex aspect-[5/6] min-h-12 items-center justify-center rounded-xl border bg-background text-2xl font-semibold tabular-nums text-foreground transition-[border-color,box-shadow,background-color] duration-150',
                    invalid
                      ? 'border-red-500 bg-danger-soft dark:border-red-400'
                      : isSuccess
                      ? 'border-emerald-500 bg-success-soft dark:border-emerald-400'
                      : isActive
                      ? 'border-primary ring-4 ring-ring/25'
                      : filled
                      ? 'border-gray-400 dark:border-gray-500'
                      : 'border-input',
                    isDisabled && 'opacity-60'
                  )}
                >
                  {filled ? (
                    digits[i]
                  ) : isActive ? (
                    <span className="h-6 w-0.5 animate-pulse rounded-full bg-primary motion-reduce:animate-none" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-gray-300 dark:bg-gray-600" />
                  )}
                </div>
              );
            })}
          </div>
          <input
            ref={ref}
            id={id}
            name={name}
            value={value}
            onChange={(e) => {
              const code = e.target.value.replace(/\D/g, '').slice(0, length);
              onChange(code);
              if (code.length === length && code !== value) onComplete?.(code);
            }}
            onFocus={(e) => {
              setFocused(true);
              // the caret always goes to the end, where the next digit is typed
              const el = e.currentTarget;
              requestAnimationFrame(() =>
                el.setSelectionRange(el.value.length, el.value.length)
              );
            }}
            onBlur={() => setFocused(false)}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="one-time-code"
            maxLength={length}
            autoFocus={autoFocus}
            disabled={isDisabled}
            aria-invalid={invalid || undefined}
            aria-describedby={description || errorMessage ? helpId : undefined}
            spellCheck={false}
            className="absolute inset-0 h-full w-full cursor-text appearance-none rounded-xl border-0 bg-transparent text-transparent caret-transparent outline-none [-webkit-text-fill-color:transparent] selection:bg-transparent disabled:cursor-not-allowed"
          />
        </div>
        {(errorMessage || description) && (
          <p
            id={helpId}
            role={invalid ? 'alert' : undefined}
            aria-live="polite"
            className={cn(
              'text-sm leading-6',
              centered && 'text-center',
              invalid ? 'text-danger-text' : 'text-muted-foreground'
            )}
          >
            {errorMessage || description}
          </p>
        )}
      </div>
    );
  }
);

export default CodeInput;
