'use client';

import * as React from 'react';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover';

type DatePickerDemoProps = {
  value?: Date;
  onValueChange?: (date: Date | undefined) => void;
  className?: string;
  placeholder?: string;
  icon?: React.ReactNode;
  renderTrigger?: (date: Date | undefined) => React.ReactNode; // ✅ Add this line
};

/**
 * @deprecated react-datepicker / Radix-calendar date picker. New code uses the NextUI DatePicker or
 * DateRangePicker (they follow the language through NextUIProvider locale), always with a label.
 * Kept until stage 3 removes the last callers.
 */
export function DatePickerDemo({
  value,
  onValueChange,
  className,
  placeholder = 'Pick a date',
  icon = (
    <img src="/svg/calendaricon2.svg" alt="calendar" width={16} height={16} />
  ),
  renderTrigger // ✅ Add this line
}: DatePickerDemoProps) {
  const [calendarOpen, setCalendarOpen] = React.useState(false);
  const [date, setDate] = React.useState<Date | undefined>(value ?? new Date());
  const [confirmed, setConfirmed] = React.useState(false); // track if OK was clicked

  // ✅ Set default value to today if undefined (once)
  React.useEffect(() => {
    if (!value) {
      const today = new Date();
      onValueChange?.(today);
    }
  }, [value, onValueChange]);

  // When calendar opens, reset state
  React.useEffect(() => {
    if (calendarOpen) {
      setDate(value ?? new Date());
      setConfirmed(false); // reset
    } else {
      // If closing without confirming, discard
      if (!confirmed) {
        setDate(value); // discard changes
      }
    }
  }, [calendarOpen, value, confirmed]);

  const handleOk = () => {
    setConfirmed(true);
    onValueChange?.(date);
    setCalendarOpen(false);
  };

  const handleCancel = () => {
    setConfirmed(false);
    setCalendarOpen(false); // closing will discard automatically
  };

  return (
    <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
      <PopoverTrigger asChild>
        {renderTrigger ? (
          <div onClick={() => setCalendarOpen(true)}>{renderTrigger(date)}</div>
        ) : (
          <div
            className={cn(
              'w-full font-normal text-black',
              !date && 'text-muted-foreground',
              className
            )}
            onClick={() => setCalendarOpen(true)}
          >
            <span className="flex w-full items-center gap-4">
              {icon}
              {date ? format(date, 'MMM d, yyyy') : <span>{placeholder}</span>}
            </span>
          </div>
        )}
      </PopoverTrigger>
      <PopoverContent className="w-full p-0" align="start">
        <Calendar
          selected={date}
          onSelect={(d) => {
            setDate(d); // local state
          }}
          mode="single"
          onOk={handleOk}
          onCancel={handleCancel}
        />
      </PopoverContent>
    </Popover>
  );
}
