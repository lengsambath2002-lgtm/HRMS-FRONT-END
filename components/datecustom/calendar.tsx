'use client';

import * as React from 'react';
import { format, addMonths } from 'date-fns';
// import { Calendar as CalendarIcon } from 'lucide-react';
import { DateRange } from 'react-day-picker';
import Image from 'next/image';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover';

interface DatePickerWithRangeProps {
  className?: string;
  value?: DateRange;
  onValueChange?: (date: DateRange | undefined) => void;
  icon?: React.ReactNode;
}

/**
 * @deprecated react-datepicker / Radix-calendar date picker. New code uses the NextUI DatePicker or
 * DateRangePicker (they follow the language through NextUIProvider locale), always with a label.
 * Kept until stage 3 removes the last callers.
 */
export function DatePickerWithRange({
  className,
  value,
  onValueChange,
  icon = (
    <img src="/svg/calendaricon.svg" alt="calendar" width={20} height={20} />
  )
}: DatePickerWithRangeProps) {
  // const [date, setDate] = React.useState<DateRange | undefined>(
  //   value || { from: new Date(), to: addDays(new Date(), 7) }
  // );

  const [date, setDate] = React.useState<DateRange | undefined>(
    value || { from: new Date(), to: addMonths(new Date(), 1) }
  );

  React.useEffect(() => {
    if (onValueChange) onValueChange(date);
  }, [date, onValueChange]);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <div
          className={cn(
            'w-full items-center justify-center rounded-lg border border-white bg-white font-normal shadow-none hover:bg-white dark:bg-black dark:text-white',
            !date && 'text-muted-foreground',
            className
          )}
        >
          <span className="flex w-full cursor-pointer items-center justify-between">
            {icon}
            {date?.from ? (
              date.to ? (
                <>
                  {format(date.from, 'LLL dd, y')} -{' '}
                  {format(date.to, 'LLL dd, y')}
                </>
              ) : (
                format(date.from, 'LLL dd, y')
              )
            ) : (
              'Select Date Range'
            )}
          </span>
        </div>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="center">
        <Calendar
          initialFocus
          mode="range"
          defaultMonth={date?.from}
          selected={date}
          onSelect={setDate}
          numberOfMonths={2}
        />
      </PopoverContent>
    </Popover>
  );
}
