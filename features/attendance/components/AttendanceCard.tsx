import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft2, ArrowRight2 } from 'iconsax-react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { KM_MONTHS } from '@/lib/i18n/tableKm';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

/**
 * Dashboard balance card (annual / special / sick leave, or overtime for a month).
 * The whole card opens its list through a stretched link on the title; the year / month
 * steppers and the "See attendance" link sit above that overlay (relative z-10), so no
 * button is nested inside another clickable element.
 */

// the title link covers the card; keyboard focus draws the ring around the whole card
const STRETCHED =
  'rounded-sm after:absolute after:inset-0 after:rounded-2xl after:content-[""] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-offset-2 focus-visible:after:ring-offset-background';
const KPI_LABEL = 'text-xs font-medium text-muted-foreground';
const KPI_VALUE =
  'text-2xl font-bold tabular-nums text-foreground [overflow-wrap:anywhere]';

const AttendanceCard = ({
  title,
  type,
  entitlement,
  remaining,
  takenValue,
  currentMonth: propCurrentMonth,
  onMonthChange,
  year,
  onYearChange,
  attendancePenalty,
  penaltyMode = 1,
  loading = false,
  className
}: any) => {
  const { t, lang } = useI18n();
  // while the numbers load: a placeholder of the same height instead of a misleading 0
  const num = (node: React.ReactNode, width = 'w-20') =>
    loading ? <Skeleton className={`my-1 h-7 ${width}`} /> : node;
  const [currentMonth, setCurrentMonth] = useState(
    propCurrentMonth || new Date()
  );
  const [currentYear, setCurrentYear] = useState(
    year ?? new Date().getFullYear()
  );
  // Parent `year` is shared across the leave cards; prefer it so all cards stay in sync.
  const displayYear = year ?? currentYear;
  // Use provided handlers if available, otherwise use local state
  const month = propCurrentMonth || currentMonth;
  const updateMonth = onMonthChange || setCurrentMonth;

  const goToPreviousMonth = () =>
    updateMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1));
  const goToNextMonth = () =>
    updateMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1));

  const getMonthYearString = () => {
    if (lang === 'km')
      return `${KM_MONTHS[month.getMonth()]} ${month.getFullYear()}`;
    return month.toLocaleString('en-US', { month: 'long', year: 'numeric' });
  };

  // where the card leads (same targets as before)
  const href =
    type === 'annual_leave' || type === 'special_leave' || type === 'sick_leave'
      ? '/requests?doc=leave'
      : type === 'total_overtime'
      ? '/requests?doc=overtime'
      : '/summary/attendance';

  const handlePrevYear = () => {
    const newYear = displayYear - 1;
    setCurrentYear(newYear);
    onYearChange?.(newYear);
  };
  const handleNextYear = () => {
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

  const stepper = (
    label: string,
    prevLabel: string,
    nextLabel: string,
    onPrev: () => void,
    onNext: () => void,
    labelWidth = 'min-w-24'
  ) => (
    <div className="relative z-10 -mr-2 -mt-1 ml-auto flex shrink-0 items-center">
      <IconButton
        label={prevLabel}
        onClick={onPrev}
        icon={<ArrowLeft2 size={18} color="currentColor" />}
      />
      <span
        className={cn(
          'whitespace-nowrap px-1 text-center text-xs font-medium tabular-nums text-secondary-fg',
          labelWidth
        )}
      >
        {label}
      </span>
      <IconButton
        label={nextLabel}
        onClick={onNext}
        icon={<ArrowRight2 size={18} color="currentColor" />}
      />
    </div>
  );

  const isLeaveType = ['annual_leave', 'special_leave', 'sick_leave'].includes(
    type
  );

  if (isLeaveType) {
    return (
      <Card interactive className={cn('flex h-full flex-col', className)}>
        <CardHeader className="items-center">
          <CardTitle className="min-w-0 flex-1">
            <Link href={href} className={STRETCHED}>
              {title}
            </Link>
          </CardTitle>
          {stepper(
            String(displayYear),
            t('a11y.prevYear'),
            t('a11y.nextYear'),
            handlePrevYear,
            handleNextYear,
            'min-w-10'
          )}
        </CardHeader>
        <CardContent className="flex flex-1 flex-col gap-3 pt-3 sm:pt-3">
          <div className="grid grid-cols-2 gap-4">
            <div className="min-w-0">
              <p className={KPI_LABEL}>{t('sumc.total')}</p>
              {num(
                <p className={KPI_VALUE}>
                  {entitlement ?? 0}{' '}
                  <span className="text-sm font-medium text-muted-foreground">
                    {t('sumc.days')}
                  </span>
                </p>
              )}
            </div>
            <div className="min-w-0 text-right">
              <p className={KPI_LABEL}>{t('sumc.remaining')}</p>
              <div className="flex justify-end">
                {num(
                  <p className={cn(KPI_VALUE, 'text-primary-text')}>
                    {remaining ?? 0}{' '}
                    <span className="text-sm font-medium text-muted-foreground">
                      {t('sumc.days')}
                    </span>
                  </p>
                )}
              </div>
            </div>
          </div>
          <div className="mt-auto space-y-2 border-t border-border pt-3">
            {loading ? (
              <Skeleton className="h-4 w-3/4" />
            ) : (
              <p className="text-sm text-secondary-fg">
                {getLeaveSummaryText(
                  displayYear,
                  takenValue,
                  lang === 'km' ? title : title.toLowerCase()
                )}
              </p>
            )}
            {/* only when there is one, and say where it comes from */}
            {/* Deduct: already taken off Remaining. Warn: counted, the balance is not reduced. */}
            {/* late / missed check-ins count against annual leave only: say it once, on that card */}
            {type === 'annual_leave' &&
              !!attendancePenalty &&
              attendancePenalty > 0 &&
              (penaltyMode === 2 ? (
                <p
                  className="text-xs font-medium text-danger-text"
                  title={t('sumc.penaltyHint')}
                >
                  {t(
                    attendancePenalty === 1
                      ? 'sumc.penaltyOne'
                      : 'sumc.penalty',
                    { n: attendancePenalty }
                  )}
                </p>
              ) : (
                <p
                  className="text-xs text-warning-text"
                  title={t('sumc.penaltyWarnHint')}
                >
                  {t(
                    attendancePenalty === 1
                      ? 'sumc.penaltyWarnOne'
                      : 'sumc.penaltyWarn',
                    { n: attendancePenalty }
                  )}{' '}
                  {/* where the late and missed check-ins are listed */}
                  <Link
                    href="/summary/attendance"
                    className="relative z-10 inline-block rounded-sm py-1 font-semibold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t('sumc.penaltySee')}
                  </Link>
                </p>
              ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card interactive className={cn('flex h-full flex-col', className)}>
      <CardHeader className="flex-wrap items-center gap-y-1">
        <CardTitle className="min-w-0 flex-1 basis-28">
          <Link href={href} className={STRETCHED}>
            {title}
          </Link>
        </CardTitle>
        {type === 'total_overtime' &&
          stepper(
            getMonthYearString(),
            t('cal.prev'),
            t('cal.next'),
            goToPreviousMonth,
            goToNextMonth
          )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3 pt-3 sm:pt-3">
        <div className="grid grid-cols-2 gap-4">
          <div className="min-w-0">
            <p className={KPI_LABEL}>{t('sumc.hoursAccumulated')}</p>
            {num(
              <p className={KPI_VALUE}>
                {t('sumc.h', { h: entitlement ?? 0 })}
              </p>
            )}
          </div>
          <div className="min-w-0 text-right">
            <p className={KPI_LABEL}>{t('sumc.remaining')}</p>
            {/* a duration such as "12 h 30 min" may wrap on a phone instead of running off the card */}
            <div className="flex justify-end">
              {num(
                <p className={cn(KPI_VALUE, 'text-primary-text')}>
                  {remaining ?? 0}
                </p>,
                'w-12'
              )}
            </div>
          </div>
        </div>
        <div className="mt-auto border-t border-border pt-3">
          {loading ? (
            <Skeleton className="h-4 w-1/3" />
          ) : (
            takenValue !== undefined && (
              <p className="text-sm text-secondary-fg">
                {t('sumc.used')}{' '}
                <span className="font-semibold tabular-nums text-foreground">
                  {takenValue ?? 0}
                </span>
                {/* a duration ("2 h 30 min") needs no "times" after it */}
                {typeof takenValue === 'number'
                  ? ` ${t(takenValue === 1 ? 'sumc.time' : 'sumc.times')}`
                  : ''}
              </p>
            )
          )}
        </div>
      </CardContent>
    </Card>
  );
};

export default AttendanceCard;
