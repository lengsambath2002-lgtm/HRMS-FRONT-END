'use client';

import * as React from 'react';
// import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover';
import { format } from 'date-fns';
import { CalendarIcon } from 'lucide-react';
import { Calendar } from '../ui/calendar';

function formatDate(date: Date | undefined) {
  if (!date) {
    return '';
  }

  // Format as "June 13, 2025" (month name, day, year)
  return format(date, 'MMMM d, yyyy');
}

export function DatePickerInput({
  value,
  onValueChange,
  className
}: {
  value: Date | undefined;
  onValueChange: (date: Date | undefined) => void;
  className?: string;
}) {
  const [calendarOpen, setCalendarOpen] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const [date, setDate] = React.useState<Date | undefined>(value ?? new Date());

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
    }
  }, [calendarOpen, value]);
  // Show current date by default if value is undefined
  const displayDate = value || new Date();
  const inputValue = formatDate(displayDate);

  React.useEffect(() => {
    setDate(value ?? new Date());
  }, [value]);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <div
          className="flex w-[170px] cursor-pointer items-center justify-between rounded-[8px] border px-[10px] py-1.5 text-sm dark:border dark:bg-background dark:hover:bg-[#2c2c2e]"
          onClick={() => setOpen(true)}
        >
          <span className="w-[120px] truncate text-sm text-gray-500 dark:text-white">
            {inputValue}
          </span>
          <CalendarIcon className="h-4 w-4 stroke-[1]" />
        </div>
      </PopoverTrigger>

      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          selected={value}
          month={date}
          onMonthChange={setDate}
          onSelect={(date) => {
            onValueChange(date);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
