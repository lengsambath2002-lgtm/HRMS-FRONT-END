'use client';
/**
 * RequestDatePicker: the day picker of the leave and overtime forms. A real button (keyboard and
 * screen-reader friendly, styled like an Input) that opens the shared Calendar in a Radix Popover.
 * Radix is used on purpose: a NextUI popover inside the Radix Dialog of these forms is blocked by
 * the Dialog's focus trap and outside-click handling.
 *
 * Same behaviour as the old components/datecustom/DatePickerInput: an empty value becomes today
 * (once), weeks start on Monday, and days before `minDate` cannot be picked.
 *
 * How to use (FormField gives it id, aria-describedby and aria-invalid):
 *   <FormField label={t('rf.startDate')} required error={errors.startDate}>
 *     <RequestDatePicker value={start} onValueChange={setStart} />
 *   </FormField>
 */
import * as React from 'react';
import { Calendar as CalendarIcon } from 'iconsax-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { INPUT_CLASSES } from '@/components/ui/input';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { fmtDay, isoDay } from '@/lib/listFormat';
import { cn } from '@/lib/utils';

export interface RequestDatePickerProps
  extends Omit<
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    'value' | 'onChange'
  > {
  value: Date | undefined;
  onValueChange: (date: Date | undefined) => void;
  /** days before this cannot be picked (e.g. an end date before the start date) */
  minDate?: Date;
}

export const RequestDatePicker = React.forwardRef<
  HTMLButtonElement,
  RequestDatePickerProps
>(({ value, onValueChange, minDate, className, ...props }, ref) => {
  const { lang } = useI18n();
  const [open, setOpen] = React.useState(false);
  const [month, setMonth] = React.useState<Date>(value ?? new Date());

  // an empty value becomes today (as the old DatePickerInput did)
  React.useEffect(() => {
    if (!value) onValueChange?.(new Date());
  }, [value, onValueChange]);

  React.useEffect(() => {
    setMonth(value ?? new Date());
  }, [value, open]);

  const shown = value ?? new Date();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          ref={ref}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(
            INPUT_CLASSES,
            'items-center justify-between gap-2 text-left tabular-nums',
            className
          )}
          {...props}
        >
          <span>{fmtDay(isoDay(shown), lang)}</span>
          <CalendarIcon
            size={16}
            color="currentColor"
            aria-hidden
            className="shrink-0 text-muted-foreground"
          />
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          weekStartsOn={1}
          disabled={minDate ? { before: minDate } : undefined}
          selected={value}
          month={month}
          onMonthChange={setMonth}
          onSelect={(date) => {
            onValueChange(date);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
});
RequestDatePicker.displayName = 'RequestDatePicker';

export default RequestDatePicker;
