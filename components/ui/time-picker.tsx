'use client';
/**
 * TimePicker: a clock popup (value "HH:mm", 24 h) positioned under or over its trigger.
 * TimePickerTrigger: the button that opens it, styled like an Input.
 *
 * How to use (the parent wrapper must be `relative`):
 *   <div className="relative">
 *     <TimePickerTrigger value={start} open={open} onClick={() => setOpen((o) => !o)}
 *       placeholder={t('ui.selectTime')} />          // inside FormField for the label
 *     <TimePicker value={start} onChange={setStart} isOpen={open} onClose={() => setOpen(false)}
 *       placement="bottom" />
 *   </div>
 * Behaviour and value format are unchanged; only the labels are translated.
 */
import React, { useState, useEffect, useRef } from 'react';
import { Clock } from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { cn } from '@/lib/utils';
import { INPUT_CLASSES } from '@/components/ui/input';

interface TimePickerProps {
  value: string;
  onChange: (time: string) => void;
  isOpen: boolean;
  onClose: () => void;
  placeholder?: string;
  triggerRef?: React.RefObject<HTMLElement | null>;
  /** 'top' = above trigger (default), 'bottom' = below trigger */
  placement?: 'top' | 'bottom';
}

type ViewMode = 'hours' | 'minutes';

const TimePicker: React.FC<TimePickerProps> = ({
  value,
  onChange,
  isOpen,
  onClose,
  placeholder = 'Select',
  triggerRef,
  placement = 'top'
}) => {
  const { t } = useI18n();
  const [viewMode, setViewMode] = useState<ViewMode>('hours');
  const [hour24, setHour24] = useState(0);
  const [minute, setMinute] = useState(0);
  const [isAM, setIsAM] = useState(true);
  const clockRef = useRef<HTMLDivElement>(null);

  // 12h display: 12 becomes 12, 0 becomes 12, 13→1, etc.
  const hour12 = hour24 === 0 ? 12 : hour24 > 12 ? hour24 - 12 : hour24;

  const to24 = (h12: number, am: boolean) =>
    h12 === 12 ? (am ? 0 : 12) : am ? h12 : h12 + 12;

  useEffect(() => {
    if (value) {
      const [h, m] = value.split(':').map((x) => parseInt(x || '0', 10));
      setHour24(h);
      setMinute(m);
      setIsAM(h < 12);
    } else {
      setHour24(0);
      setMinute(0);
      setIsAM(true);
    }
  }, [value]);

  const commit = (h: number, m: number) => {
    const str = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    onChange(str);
  };

  const handleHourSelect = (h12: number) => {
    const h = to24(h12, isAM);
    setHour24(h);
    commit(h, minute);
    setViewMode('minutes');
  };

  const handleMinuteSelect = (m: number) => {
    setMinute(m);
    commit(hour24, m);
    setViewMode('minutes'); // stay on minutes after pick
  };

  const handleAMPM = (am: boolean) => {
    setIsAM(am);
    const h = to24(hour12, am);
    setHour24(h);
    commit(h, minute);
  };

  const handleOK = () => {
    commit(hour24, minute);
    onClose();
  };

  const handleCancel = () => {
    if (value) {
      const [h, m] = value.split(':').map((x) => parseInt(x || '0', 10));
      setHour24(h);
      setMinute(m);
      setIsAM(h < 12);
    }
    onClose();
  };

  const handAngle =
    viewMode === 'hours' ? (hour12 * 30) % 360 : (minute * 6) % 360;

  const getClockNumbers = () => {
    const r = 40;
    const cx = 50;
    const cy = 50;
    if (viewMode === 'hours') {
      return Array.from({ length: 12 }, (_, i) => {
        const v = i + 1;
        const rad = ((v * 30 - 90) * Math.PI) / 180;
        return {
          value: v,
          x: cx + r * Math.cos(rad),
          y: cy + r * Math.sin(rad)
        };
      });
    }
    return Array.from({ length: 12 }, (_, i) => {
      const v = i * 5;
      const rad = ((v * 6 - 90) * Math.PI) / 180;
      return {
        value: v,
        x: cx + r * Math.cos(rad),
        y: cy + r * Math.sin(rad)
      };
    });
  };

  const onClockClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!clockRef.current) return;
    const rect = clockRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const angle =
      (Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI + 90;
    const a = angle < 0 ? angle + 360 : angle;

    if (viewMode === 'hours') {
      let h = Math.round(a / 30);
      if (h === 0 || h === 12) h = 12;
      else if (h > 12) h -= 12;
      handleHourSelect(h);
    } else {
      let m = Math.round(a / 6);
      if (m === 60) m = 0;
      m = Math.round(m / 5) * 5;
      if (m === 60) m = 0;
      handleMinuteSelect(m);
    }
  };

  if (!isOpen) return null;

  const clockNumbers = getClockNumbers();

  const positionClass =
    placement === 'bottom'
      ? 'top-full left-1/2 mt-1'
      : 'bottom-full left-1/2 mt-1';

  return (
    <div
      className={`w-50 absolute left-1/2 z-popover mt-1 -translate-x-1/2 rounded-xl border border-border bg-background shadow-lg ${positionClass}`}
      role="dialog"
      aria-label={t('ui.selectTime')}
      onClick={(e) => e.stopPropagation()}
    >
      {/* Digital time + AM/PM */}
      <div className="flex items-center justify-between border-b border-gray-200 px-2 py-1 dark:border-gray-700">
        <div className="flex items-baseline gap-1">
          <button
            type="button"
            onClick={() => setViewMode('hours')}
            className={`text-lg transition-colors ${
              viewMode === 'hours'
                ? 'font-semibold text-gray-900 dark:text-white'
                : 'font-light text-muted-foreground'
            }`}
          >
            {String(hour12).padStart(2, '0')}
          </button>
          <span className="text-lg text-muted-foreground">:</span>
          <button
            type="button"
            onClick={() => setViewMode('minutes')}
            className={`text-lg transition-colors ${
              viewMode === 'minutes'
                ? 'font-semibold text-gray-900 dark:text-white'
                : 'font-light text-muted-foreground'
            }`}
          >
            {String(minute).padStart(2, '0')}
          </button>
        </div>
        <div className="flex">
          <button
            type="button"
            onClick={() => handleAMPM(true)}
            className={`px-2 py-1 text-sm font-medium ${
              isAM
                ? 'text-gray-900 dark:text-white'
                : 'text-gray-400 dark:text-gray-500'
            }`}
          >
            AM
          </button>
          <button
            type="button"
            onClick={() => handleAMPM(false)}
            className={`px-2 py-1 text-sm font-medium ${
              !isAM
                ? 'text-gray-900 dark:text-white'
                : 'text-gray-400 dark:text-gray-500'
            }`}
          >
            PM
          </button>
        </div>
      </div>

      {/* Arrows + clock – like DemoItem "Static variant" */}
      <div className="mb-1 px-2">
        <div className="mt-1 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('hours')}
            className={`rounded transition-colors ${
              viewMode === 'hours'
                ? 'bg-blue-100 text-blue-600 dark:border dark:bg-background '
                : 'text-gray-400 hover:bg-gray-100 dark:border dark:bg-background dark:hover:bg-gray-800'
            }`}
            aria-label={t('ui.hours')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M15.41 16.59L10.83 12l4.58-4.59L14 6l-6 6 6 6 1.41-1.41z" />
            </svg>
          </button>
          <span className="min-w-[4rem] text-center text-xs text-gray-500 dark:text-gray-400">
            {viewMode === 'hours' ? t('ui.hours') : t('ui.minutes')}
          </span>
          <button
            type="button"
            onClick={() => setViewMode('minutes')}
            className={`rounded transition-colors ${
              viewMode === 'minutes'
                ? 'bg-blue-100 text-blue-600 dark:border dark:bg-background'
                : 'text-gray-400 hover:bg-gray-100 dark:border dark:bg-background dark:hover:bg-gray-800'
            }`}
            aria-label={t('ui.minutes')}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6-1.41-1.41z" />
            </svg>
          </button>
        </div>

        <div
          ref={clockRef}
          className="relative aspect-square w-40 cursor-pointer rounded-full bg-gray-100 dark:border dark:bg-background"
          onClick={onClockClick}
        >
          {clockNumbers.map(({ value: v, x, y }) => {
            const selected =
              viewMode === 'hours'
                ? v === hour12
                : v === minute ||
                  (minute % 5 !== 0 && Math.abs(v - minute) < 3);
            return (
              <button
                key={v}
                type="button"
                className={`absolute z-10 flex h-6 w-6 items-center justify-center rounded-full text-sm font-medium transition-colors ${
                  selected
                    ? 'bg-blue-500 text-white dark:bg-blue-600'
                    : 'text-gray-700 hover:bg-blue-100 dark:text-gray-300 dark:hover:bg-gray-700'
                }`}
                style={{
                  left: `${x}%`,
                  top: `${y}%`,
                  transform: 'translate(-50%, -50%)'
                }}
                onClick={(ev) => {
                  ev.stopPropagation();
                  if (viewMode === 'hours') handleHourSelect(v);
                  else handleMinuteSelect(v);
                }}
              >
                {v}
              </button>
            );
          })}
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 origin-bottom"
            style={{
              transform: `translate(-50%, -100%) rotate(${handAngle}deg)`
            }}
          >
            <div className="h-16 w-0.5 bg-blue-500 dark:bg-blue-400" />
          </div>
          <div className="pointer-events-none absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-500 ring-2 ring-white dark:bg-blue-400 dark:ring-gray-800" />
        </div>
      </div>

      {/* Actions – like CANCEL / OK */}
      {/* <div className="flex justify-end gap-2 border-t border-gray-200 px-4 py-2 dark:border-gray-700">
        <button
          type="button"
          onClick={handleCancel}
          className="text-sm font-medium text-gray-600"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={handleOK}
          className="text-sm font-medium text-blue-600"
        >
          OK
        </button>
      </div> */}
    </div>
  );
};

export interface TimePickerTriggerProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'value'> {
  /** "HH:mm" or empty */
  value?: string;
  open?: boolean;
  placeholder?: string;
}

/** Button that opens a TimePicker; looks like an Input and announces the popup state. */
export const TimePickerTrigger = React.forwardRef<
  HTMLButtonElement,
  TimePickerTriggerProps
>(({ value, open, placeholder, className, type = 'button', ...props }, ref) => {
  const { t } = useI18n();
  return (
    <button
      ref={ref}
      type={type}
      aria-haspopup="dialog"
      aria-expanded={!!open}
      className={cn(
        INPUT_CLASSES,
        'items-center justify-between gap-2 text-left tabular-nums',
        !value && 'text-muted-foreground',
        className
      )}
      {...props}
    >
      <span className="truncate">
        {value || placeholder || t('ui.selectTime')}
      </span>
      <Clock
        size={16}
        color="currentColor"
        aria-hidden
        className="shrink-0 text-muted-foreground"
      />
    </button>
  );
});
TimePickerTrigger.displayName = 'TimePickerTrigger';

export default TimePicker;
