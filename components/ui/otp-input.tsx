'use client';
/**
 * OtpInput: one-time code as ONE field (replaces Chakra PinInput's 6 boxes). The phone keyboard
 * shows digits and iOS / Android offer the code from the SMS or e-mail (autocomplete one-time-code).
 *
 * How to use:
 *   <OtpInput value={code} onChange={setCode} onComplete={(c) => verify(c)}
 *     label={t('ui.otpLabel')} isInvalid={!!err} errorMessage={err} />
 *
 * Only digits are kept, up to `length` (default 6). `onComplete` fires once the code is full.
 * `onChange` gets the code as a string; split it yourself if old code keeps an array of digits.
 */
import * as React from 'react';
import { Input } from '@nextui-org/react';
import { useI18n } from '@/lib/i18n/LanguageProvider';

export interface OtpInputProps {
  value: string;
  onChange: (code: string) => void;
  onComplete?: (code: string) => void;
  length?: number;
  /** visible label (default t('ui.otpLabel')) */
  label?: string;
  /** hide the label visually (still read by screen readers) */
  hideLabel?: boolean;
  isInvalid?: boolean;
  errorMessage?: React.ReactNode;
  description?: React.ReactNode;
  isDisabled?: boolean;
  autoFocus?: boolean;
  name?: string;
  className?: string;
}

export function OtpInput({
  value,
  onChange,
  onComplete,
  length = 6,
  label,
  hideLabel,
  isInvalid,
  errorMessage,
  description,
  isDisabled,
  autoFocus,
  name,
  className
}: OtpInputProps) {
  const { t } = useI18n();
  const shownLabel = label ?? t('ui.otpLabel');
  return (
    <Input
      name={name}
      value={value}
      onValueChange={(v) => {
        const code = v.replace(/\D/g, '').slice(0, length);
        onChange(code);
        if (code.length === length && code !== value) onComplete?.(code);
      }}
      label={hideLabel ? undefined : shownLabel}
      aria-label={shownLabel}
      labelPlacement="outside"
      placeholder={'•'.repeat(length)}
      variant="bordered"
      radius="md"
      size="lg"
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={length}
      autoFocus={autoFocus}
      isDisabled={isDisabled}
      isInvalid={isInvalid}
      errorMessage={errorMessage}
      description={description}
      validationBehavior="aria"
      className={className}
      classNames={{
        input: 'text-center text-lg tracking-[0.5em] tabular-nums'
      }}
    />
  );
}

export default OtpInput;
