import React, { useState } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import {
  Popover,
  PopoverTrigger,
  PopoverContent
} from '@/components/ui/popover';
import { useRouter } from 'next/navigation';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { KM_MONTHS } from '@/lib/i18n/tableKm';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';

// Helper function to pluralize 'time' based on count
const pluralize = (count: number, singular: string, plural: string) =>
  count === 1 ? singular : plural;

const AttendanceCard = ({
  title,
  type,
  entitlement,
  remaining,
  takenValue,
  icon,
  since,
  policiesContent,
  currentMonth: propCurrentMonth,
  onMonthChange,
  year,
  onYearChange,
  attendancePenalty,
  penaltyMode = 1,
  loading = false
}: any) => {
  const router = useRouter();
  const { t, lang } = useI18n();
  // while the numbers load: a placeholder of the same height instead of a misleading 0
  const num = (node: React.ReactNode, width = 'w-20') =>
    loading ? <Skeleton className={`my-1 h-5 ${width}`} /> : node;
  const [currentMonth, setCurrentMonth] = useState(
    propCurrentMonth || new Date()
  );
  const [currentYear, setCurrentYear] = useState(
    year ?? new Date().getFullYear()
  );
  // Parent `year` is shared across carousel cards; prefer it so all slides stay in sync.
  const displayYear = year ?? currentYear;
  // Use provided handlers if available, otherwise use local state
  const month = propCurrentMonth || currentMonth;
  const updateMonth = onMonthChange || setCurrentMonth;

  // Month navigation functions
  const goToPreviousMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    updateMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1));
  };

  const goToNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    updateMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1));
  };

  const getMonthYearString = () => {
    if (lang === 'km')
      return `${KM_MONTHS[month.getMonth()]} ${month.getFullYear()}`;
    return month.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  };

  // This function now it hold
  const detailSummary = () => {
    if (type === 'total') {
      router.push('/summary/attendance');
    } else if (
      type === 'annual_leave' ||
      type === 'special_leave' ||
      type === 'sick_leave'
    ) {
      router.push('/requests');
    } else if (type === 'total_overtime') {
      router.push('/requests?type=overtime');
    } else {
      router.push('/summary/attendance');
    }
  };

  // === Year navigation functions ===
  const handlePrevYear = (e: React.MouseEvent) => {
    e.stopPropagation();
    const newYear = displayYear - 1;
    setCurrentYear(newYear);
    onYearChange?.(newYear);
  };

  const handleNextYear = (e: React.MouseEvent) => {
    e.stopPropagation();
    const newYear = displayYear + 1;
    setCurrentYear(newYear);
    onYearChange?.(newYear);
  };

  const getLeaveSummaryText = (
    year: number,
    taken?: number,
    leaveName?: string
  ) => {
    if (!taken || taken === 0)
      return t('sumc.notTaken', { year, name: leaveName || '' });
    return t(taken === 1 ? 'sumc.takenOne' : 'sumc.taken', {
      year,
      n: taken,
      name: leaveName || ''
    });
  };
  // Only show the new design for leave types
  const isLeaveType = ['annual_leave', 'special_leave', 'sick_leave'].includes(
    type
  );

  if (isLeaveType) {
    return (
      <Card
        className="cursor-pointer rounded-xl border-0 bg-white/80 shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-shadow hover:bg-white hover:shadow-md dark:border dark:bg-transparent"
        onClick={detailSummary}
      >
        <CardHeader className="pb-1.5 pt-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg font-medium text-gray-800 dark:text-gray-100">
              {title}
            </CardTitle>
            {/* Year navigation */}
            <div className="flex items-center justify-end">
              <button
                onClick={handlePrevYear}
                aria-label={t('a11y.prevYear')}
                className="-m-1 rounded-full p-2 hover:bg-gray-200 dark:hover:bg-gray-700"
              >
                <ChevronLeft className="h-5 w-5 text-gray-600 dark:text-gray-400" />
              </button>
              <span className="w-24 text-center text-xs font-medium text-gray-500 dark:text-gray-400">
                {displayYear}
              </span>
              <button
                onClick={handleNextYear}
                aria-label={t('a11y.nextYear')}
                className="-m-1 rounded-full p-2 hover:bg-gray-200 dark:hover:bg-gray-700"
              >
                <ChevronRight className="h-5 w-5 text-gray-600 dark:text-gray-400" />
              </button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 pb-4">
          <div className="flex items-end justify-between gap-4 px-5">
            <div className="space-y-0.5">
              <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500">
                {t('sumc.total')}
              </p>
              {num(
                <p className="text-lg font-semibold tabular-nums text-[#596AF4] dark:text-[#7B8CF7]">
                  {entitlement ?? 0} {t('sumc.days')}
                </p>
              )}
            </div>
            <div className="space-y-0.5 text-right">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500">
                {t('sumc.remaining')}
              </p>
              <div className="flex justify-end">
                {num(
                  <p className="text-lg font-semibold tabular-nums text-[#596AF4] dark:text-[#7B8CF7]">
                    {remaining ?? 0} {t('sumc.days')}
                  </p>
                )}
              </div>
            </div>
          </div>
          <div className="h-px bg-gray-200 dark:bg-gray-700" />
          {loading ? (
            <Skeleton className="h-3.5 w-3/4" />
          ) : (
            <p className="text-xs text-gray-600 dark:text-gray-400">
              {getLeaveSummaryText(
                displayYear,
                takenValue,
                lang === 'km' ? title : title.toLowerCase()
              )}
            </p>
          )}
          {/* only when there is one, and say where it comes from */}
          {/* Deduct: already taken off Remaining. Warn: counted, the balance is not reduced. */}
          {!!attendancePenalty &&
            attendancePenalty > 0 &&
            (penaltyMode === 2 ? (
              <p
                className="text-xs text-red-600 dark:text-red-400"
                title={t('sumc.penaltyHint')}
              >
                {t(
                  attendancePenalty === 1 ? 'sumc.penaltyOne' : 'sumc.penalty',
                  { n: attendancePenalty }
                )}
              </p>
            ) : (
              <p
                className="text-xs text-amber-600 dark:text-amber-400"
                title={t('sumc.penaltyWarnHint')}
              >
                {t(
                  attendancePenalty === 1
                    ? 'sumc.penaltyWarnOne'
                    : 'sumc.penaltyWarn',
                  { n: attendancePenalty }
                )}{' '}
                {/* where the late and missed check-ins are listed */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    router.push('/summary/attendance');
                  }}
                  className="font-medium underline underline-offset-2"
                >
                  {t('sumc.penaltySee')}
                </button>
              </p>
            ))}
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="" onClick={detailSummary}>
      <CardHeader className="pb-1.5 pt-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-medium text-gray-800 dark:text-gray-100">
            {title}
          </CardTitle>
          {type === 'total_overtime' && (
            <div className="flex items-center gap-2">
              <button
                onClick={goToPreviousMonth}
                className="-m-1 rounded-full p-2 hover:bg-gray-200 dark:hover:bg-gray-700"
                title={t('cal.prev')}
                aria-label={t('cal.prev')}
              >
                <ChevronLeft className="h-5 w-5 text-gray-600 dark:text-gray-400" />
              </button>
              <span className="w-24 text-center text-xs font-medium text-gray-500 dark:text-gray-400">
                {getMonthYearString()}
              </span>
              <button
                onClick={goToNextMonth}
                className="-m-1 rounded-full p-2 hover:bg-gray-200 dark:hover:bg-gray-700"
                title={t('cal.next')}
                aria-label={t('cal.next')}
              >
                <ChevronRight className="h-5 w-5 text-gray-600 dark:text-gray-400" />
              </button>
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pb-4">
        <div className="flex items-end justify-between gap-4 px-1 sm:px-5">
          <div className="shrink-0 space-y-0.5">
            <p className="whitespace-nowrap text-xs font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500">
              {t('sumc.hoursAccumulated')}
            </p>
            {num(
              <p className="whitespace-nowrap text-base font-semibold tabular-nums text-[#596AF4] dark:text-[#7B8CF7] sm:text-lg">
                {t('sumc.h', { h: entitlement ?? 0 })}
              </p>
            )}
          </div>
          <div className="min-w-0 space-y-0.5 text-right">
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-400 dark:text-gray-500">
              {t('sumc.remaining')}
            </p>
            {/* a duration such as "12 h 30 min" may wrap on a phone instead of running off the card */}
            <div className="flex justify-end">
              {num(
                <p className="text-base font-semibold tabular-nums leading-tight text-[#596AF4] dark:text-[#7B8CF7] sm:text-lg">
                  {remaining ?? 0}
                </p>,
                'w-12'
              )}
            </div>
          </div>
        </div>
        <div className="h-px bg-gray-200 dark:bg-gray-700" />
        {loading ? (
          <Skeleton className="h-3.5 w-1/3" />
        ) : (
          takenValue !== undefined && (
            <p className="text-xs text-gray-600 dark:text-gray-400">
              {t('sumc.used')}{' '}
              <span className="font-bold text-amber-600 dark:text-amber-400">
                {takenValue ?? 0}
              </span>
              {/* a duration ("2 h 30 min") needs no "times" after it */}
              {typeof takenValue === 'number'
                ? ` ${t(takenValue === 1 ? 'sumc.time' : 'sumc.times')}`
                : ''}
            </p>
          )
        )}
      </CardContent>
    </Card>
  );
};

export default AttendanceCard;
