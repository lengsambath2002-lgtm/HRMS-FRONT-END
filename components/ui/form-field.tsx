'use client';
/**
 * FormField: visible label + control + help or error, wired for screen readers.
 *
 * How to use:
 *   <FormField label={t('rf.reason')} required help={t('rf.reasonHint')} error={errors.reason}>
 *     <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
 *   </FormField>
 *
 * The single child is cloned with `id`, `aria-describedby` and `aria-invalid` (and `aria-required`
 * when required), so it must be the focusable control itself: Input, Textarea, NativeSelect,
 * a Radix SelectTrigger, TimePickerTrigger, or a native element. Pass `id` to use your own id.
 * For a group of controls (radios, date range) use <Fieldset legend=…> instead.
 * NextUI fields don't need this: give them `label`, `isInvalid`, `errorMessage`.
 */
import * as React from 'react';
import { Danger } from 'iconsax-react';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/LanguageProvider';

export interface FormFieldProps {
  label: React.ReactNode;
  children: React.ReactElement;
  required?: boolean;
  help?: React.ReactNode;
  error?: React.ReactNode;
  /** id for the control (default: generated) */
  id?: string;
  className?: string;
  /** hide the label visually (still read by screen readers) */
  hideLabel?: boolean;
}

export function FormField({
  label,
  children,
  required,
  help,
  error,
  id,
  className,
  hideLabel
}: FormFieldProps) {
  const { t } = useI18n();
  const auto = React.useId();
  const controlId = id ?? children.props.id ?? `ff-${auto}`;
  const helpId = help ? `${controlId}-help` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy =
    [children.props['aria-describedby'], helpId, errorId]
      .filter(Boolean)
      .join(' ') || undefined;

  const control = React.cloneElement(children, {
    id: controlId,
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : children.props['aria-invalid'],
    'aria-required': required || children.props['aria-required']
  });

  return (
    <div className={cn('space-y-1.5', className)}>
      <label
        htmlFor={controlId}
        className={cn(
          'block text-sm font-medium text-secondary-fg',
          hideLabel && 'sr-only'
        )}
      >
        {label}
        {required && (
          <>
            <span aria-hidden className="ml-0.5 text-red-600 dark:text-red-400">
              *
            </span>
            <span className="sr-only"> ({t('ui.required')})</span>
          </>
        )}
      </label>
      {control}
      {help && !error && (
        <p id={helpId} className="text-xs text-muted-foreground">
          {help}
        </p>
      )}
      {help && error && (
        <p id={helpId} className="sr-only">
          {help}
        </p>
      )}
      {error && (
        <p
          id={errorId}
          className="flex items-start gap-1 text-xs font-medium text-danger-text"
        >
          <Danger
            size={14}
            color="currentColor"
            aria-hidden
            className="mt-px shrink-0"
          />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

/** A group of related controls (radios, a date range) with a visible legend. */
export function Fieldset({
  legend,
  children,
  className,
  error
}: {
  legend: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  error?: React.ReactNode;
}) {
  return (
    <fieldset className={cn('space-y-2', className)}>
      <legend className="mb-1.5 text-sm font-semibold text-foreground">
        {legend}
      </legend>
      {children}
      {error && (
        <p role="alert" className="text-xs font-medium text-danger-text">
          {error}
        </p>
      )}
    </fieldset>
  );
}

export default FormField;
