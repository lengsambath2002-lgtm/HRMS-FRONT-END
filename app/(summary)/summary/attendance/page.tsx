'use client';
/**
 * My attendance (phone first).
 *   1. Today: the state in words, times, a late / early hint and the big "Hold to check in" button.
 *   2. The month: totals and the one strong filter (All / Late / Left early / Missed / Absent / Leave),
 *      then a calendar (icon + colour per day, legend in words) or the list of days. Computers show
 *      both side by side.
 *   3. A day opens in a window; on a problem day its main action is "Ask for a correction", which opens
 *      the company's attendance correction form (the request system) for that day.
 * Data: GET attendance/me/present for the month (refreshed after a punch, every 30 s and on focus).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarTick,
  Edit2,
  Grid2,
  RowVertical,
  Warning2
} from 'iconsax-react';
import { usePhone } from '@/lib/device';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { PeriodStepper } from '@/components/lists/ListControls';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { CalendarSkeleton } from '@/components/ui/skeletons';
import { ErrorState } from '@/components/ui/error-state';
import { TONE_CLASSES } from '@/lib/ui/status';
import { attendancesByUser } from '@/features/attendance/api/attendances';
import { usePunch } from '@/features/attendance/hooks/usePunch';
import { getActiveForms } from '@/features/requests/api/forms';
import NewFormRequest from '@/features/requests/components/forms/NewFormRequest';
import { StatusTabs } from '@/features/requests/components/requestRows';
import TodayHero from '@/features/attendance/components/TodayHero';
import MonthCalendar from '@/features/attendance/components/MonthCalendar';
import DayDetail from '@/features/attendance/components/DayDetail';
import {
  DayTagList,
  KindIcon,
  PunchTime
} from '@/features/attendance/components/dayParts';
import {
  type AttDay,
  type DayKind,
  KIND_TONE,
  appNow,
  awayOnLeave,
  canCorrect,
  dayKind,
  durationMinutes,
  fmtHours,
  isOff,
  isProblem,
  punched,
  workedMinutes
} from '@/features/attendance/dayStatus';
import { errorMessage } from '@/features/employees/api/management';
import { whenNoNextUiModal } from '@/lib/ui/overlay';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { fmtDay, fmtMonth, fmtWeekday, isoDay } from '@/lib/listFormat';
import { cn } from '@/lib/utils';

type Filter = 'ALL' | 'LATE' | 'EARLY' | 'MISSED' | 'ABSENT' | 'LEAVE';
type View = 'calendar' | 'list';

const IS: Record<
  Exclude<Filter, 'ALL'>,
  (d: AttDay, today: string) => boolean
> = {
  LATE: (d) => d.lateIn === 1 && !isOff(d),
  EARLY: (d) => d.earlyOut === 1 && !isOff(d),
  // one punch missing (both missing is Absent)
  MISSED: (d, today) => {
    const k = dayKind(d, today);
    return (
      !isOff(d) &&
      (d.missIn === 1 || d.missOut === 1) &&
      k !== 'absent' &&
      k !== 'leave'
    );
  },
  ABSENT: (d, today) => dayKind(d, today) === 'absent',
  LEAVE: (d) => !!d.reason || !!d.expDay
};

export default function MyAttendancePage() {
  const phone = usePhone();
  const { t, lang } = useI18n();
  // the company's clock (UTC+7), ticking each minute: "today" and "worked so far"
  const [now, setNow] = useState(() => appNow());
  useEffect(() => {
    const id = setInterval(() => setNow(appNow()), 60_000);
    return () => clearInterval(id);
  }, []);
  const today = isoDay(now);
  const [ym, setYm] = useState(() => ({
    y: now.getFullYear(),
    m: now.getMonth()
  }));
  const [rows, setRows] = useState<AttDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [view, setView] = useState<View>('calendar');
  const [detail, setDetail] = useState<{ open: boolean; day: AttDay | null }>({
    open: false,
    day: null
  });
  // the company's attendance correction form (null: none, or not loaded)
  const [correctionId, setCorrectionId] = useState<number | null>(null);
  const [correction, setCorrection] = useState<{
    formId: number;
    values: Record<string, string>;
  } | null>(null);

  const isThisMonth = ym.y === now.getFullYear() && ym.m === now.getMonth();

  // quiet: refresh in place (after a punch, or every 30 s) without the loading state
  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) {
        setLoading(true);
        setError(null);
      }
      try {
        const n = appNow();
        const start = new Date(ym.y, ym.m, 1);
        const last = new Date(ym.y, ym.m + 1, 0);
        const thisMonth = ym.y === n.getFullYear() && ym.m === n.getMonth();
        const end = thisMonth ? n : last; // the future has nothing to show
        const r: any = await attendancesByUser({
          startDate: isoDay(start),
          endDate: isoDay(end)
        });
        const p = r?.data?.payload;
        setRows(Array.isArray(p) ? p : p?.attendance ?? []);
        setError(null);
      } catch (e) {
        if (quiet) return; // keep what is shown; the next refresh tries again
        setRows([]);
        setError(t('list.loadFailed', { msg: errorMessage(e) }));
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ym.y, ym.m]
  );
  useEffect(() => {
    load();
  }, [load]);

  // Live: a check-in or check-out made here or with the Scan button shows straight away...
  const punches = usePunch((s) => s.version);
  useEffect(() => {
    if (punches > 0) load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [punches]);
  // ...and ones made elsewhere (QR code, attendance machine, another device): refresh this month
  // every 30 s while the page is on screen, and as soon as the person comes back to it.
  useEffect(() => {
    if (!isThisMonth) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') load(true);
    };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [isThisMonth, load]);

  // is there an attendance correction form to send? (hidden when HR turned it off)
  useEffect(() => {
    getActiveForms()
      .then((r) => {
        const f = (r.data.payload ?? []).find(
          (x) => x.kind === 'ATTENDANCE_CORRECTION' && x.active !== false
        );
        setCorrectionId(f ? f.id : null);
      })
      .catch(() => setCorrectionId(null));
  }, []);

  const byDate = useMemo(() => new Map(rows.map((d) => [d.date, d])), [rows]);
  const todayRow = byDate.get(today);
  // the list: working days, plus weekends and holidays only when the person punched
  const listed = useMemo(
    () =>
      rows
        .filter((d) => !(d.dayName === 'WEEKEND' || d.holiday) || punched(d))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [rows]
  );
  const counts = useMemo(() => {
    const c: Record<Filter, number> = {
      ALL: listed.length,
      LATE: 0,
      EARLY: 0,
      MISSED: 0,
      ABSENT: 0,
      LEAVE: 0
    };
    listed.forEach((d) =>
      (Object.keys(IS) as Exclude<Filter, 'ALL'>[]).forEach((k) => {
        if (IS[k](d, today)) c[k] += 1;
      })
    );
    return c;
  }, [listed, today]);
  const present = useMemo(
    () =>
      listed.filter((d) => !isOff(d) && punched(d) && !awayOnLeave(d)).length,
    [listed]
  );
  const hours = useMemo(
    () => listed.reduce((s, d) => s + (workedMinutes(d, today, now) ?? 0), 0),
    [listed, today, now]
  );
  const matches = (d: AttDay) => filter === 'ALL' || IS[filter](d, today);
  const shown = useMemo(
    () =>
      filter === 'ALL' ? listed : listed.filter((d) => IS[filter](d, today)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listed, filter, today]
  );
  // past days with a missing punch (today can still be punched)
  const toFix = listed.filter(
    (d) => d.date !== today && (IS.MISSED(d, today) || IS.ABSENT(d, today))
  ).length;

  const step = (delta: number) => {
    setYm(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
    setDetail({ open: false, day: null });
  };

  const correctable = (d: AttDay) =>
    correctionId !== null &&
    isProblem(dayKind(d, today)) &&
    canCorrect(d.date, today);
  /** Opens the correction form for a day, once no other NextUI window is open or closing. */
  const askCorrection = (d: AttDay) => {
    if (correctionId === null) return;
    setDetail((s) => ({ ...s, open: false }));
    const values: Record<string, string> = { date: d.date };
    if (d.checkIn) values.checkIn = d.checkIn.slice(0, 5);
    if (d.checkOut) values.checkOut = d.checkOut.slice(0, 5);
    whenNoNextUiModal(() => setCorrection({ formId: correctionId, values }));
  };
  const openDay = (d: AttDay) => setDetail({ open: true, day: d });

  const dateLabel = (d: AttDay) =>
    `${fmtWeekday(d.date, lang)} ${fmtDay(d.date, lang, false)}`;
  const inHint = (d: AttDay) =>
    d.lateIn === 1 && !isOff(d)
      ? t('att.lateBy', { m: durationMinutes(d.lateTime) })
      : undefined;
  const outHint = (d: AttDay) =>
    d.earlyOut === 1 && !isOff(d)
      ? t('att.earlyBy', { m: durationMinutes(d.earlyOutTime) })
      : !d.checkOut && d.checkIn && d.date === today
      ? t('my.notYet')
      : undefined;

  const columns: Column<AttDay>[] = [
    {
      // phones: one card body (date, result, times and hours)
      key: 'card',
      header: t('my.date'),
      phone: 'title',
      phoneOnly: true,
      cell: (d) => (
        <div className="space-y-2 font-normal">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-foreground">
              {dateLabel(d)}
            </span>
            <DayTagList d={d} today={today} className="justify-end" />
          </div>
          <div className="grid grid-cols-3 gap-2 text-sm">
            <div>
              <div className="text-xs text-muted-foreground">
                {t('my.checkIn')}
              </div>
              <PunchTime time={d.checkIn} hint={inHint(d)} />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">
                {t('my.checkOut')}
              </div>
              <PunchTime
                time={d.checkOut}
                hint={outHint(d)}
                hintTone={d.earlyOut === 1 ? 'warning' : 'muted'}
              />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">
                {t('att.hours')}
              </div>
              <span className="font-medium tabular-nums text-foreground">
                {fmtHours(workedMinutes(d, today, now))}
              </span>
            </div>
          </div>
          {(d.holiday || d.reason || d.expDay) && (
            <p className="line-clamp-2 text-xs text-muted-foreground">
              {d.holiday || d.reason || d.expDay}
            </p>
          )}
        </div>
      )
    },
    {
      key: 'date',
      header: t('my.date'),
      phone: 'hide',
      cell: (d) => (
        <div className="whitespace-nowrap">
          <div className="font-medium text-foreground">{dateLabel(d)}</div>
          <div className="text-xs tabular-nums text-muted-foreground">
            {d.startTime && d.endTime
              ? `${d.startTime.slice(0, 5)}–${d.endTime.slice(0, 5)}`
              : ''}
          </div>
        </div>
      )
    },
    {
      key: 'in',
      header: t('my.checkIn'),
      phone: 'hide',
      cell: (d) => <PunchTime time={d.checkIn} hint={inHint(d)} />
    },
    {
      key: 'out',
      header: t('my.checkOut'),
      phone: 'hide',
      cell: (d) => (
        <PunchTime
          time={d.checkOut}
          hint={outHint(d)}
          hintTone={d.earlyOut === 1 ? 'warning' : 'muted'}
        />
      )
    },
    {
      key: 'hours',
      header: t('att.hours'),
      phone: 'hide',
      className: 'whitespace-nowrap tabular-nums',
      cell: (d) => fmtHours(workedMinutes(d, today, now))
    },
    {
      key: 'result',
      header: t('my.result'),
      phone: 'hide',
      cell: (d) => <DayTagList d={d} today={today} />
    },
    {
      key: 'note',
      header: t('my.note'),
      phone: 'hide',
      wideOnly: true,
      className: 'max-w-[200px] truncate text-muted-foreground',
      cell: (d) => d.holiday || d.reason || d.expDay || '—'
    }
  ];

  const tabIcon = (k: DayKind) => (
    <span
      className={cn(
        'flex h-4 w-4 items-center justify-center rounded-full',
        TONE_CLASSES[KIND_TONE[k]]
      )}
    >
      <KindIcon kind={k} size={10} />
    </span>
  );
  const statusOptions = [
    { key: 'ALL' as Filter, label: t('my.allDays'), count: counts.ALL },
    {
      key: 'LATE' as Filter,
      label: t('my.late'),
      count: counts.LATE,
      icon: tabIcon('late')
    },
    {
      key: 'EARLY' as Filter,
      label: t('my.early'),
      count: counts.EARLY,
      icon: tabIcon('early')
    },
    {
      key: 'MISSED' as Filter,
      label: t('my.missed'),
      count: counts.MISSED,
      icon: tabIcon('missOut')
    },
    {
      key: 'ABSENT' as Filter,
      label: t('att.kind.absent'),
      count: counts.ABSENT,
      icon: tabIcon('absent')
    },
    {
      key: 'LEAVE' as Filter,
      label: t('att.kind.leave'),
      count: counts.LEAVE,
      icon: tabIcon('leave')
    }
  ].map((o) => (loading ? { ...o, count: undefined } : o));

  const monthLabel = fmtMonth(ym.y, ym.m, lang);
  const stepper = (
    <PeriodStepper
      label={monthLabel}
      onPrev={() => step(-1)}
      onNext={() => step(1)}
      nextDisabled={isThisMonth}
    />
  );

  const calendar = loading ? (
    <CalendarSkeleton className="border-0 p-0 shadow-none" />
  ) : (
    <MonthCalendar
      year={ym.y}
      month0={ym.m}
      days={byDate}
      today={today}
      matches={filter === 'ALL' ? undefined : matches}
      onPick={openDay}
      selected={detail.open ? detail.day?.date : null}
    />
  );

  const list = (
    <ResponsiveList
      rows={shown}
      columns={columns}
      rowKey={(d) => d.date}
      loading={loading}
      error={error}
      onRetry={() => load()}
      empty={
        filter === 'ALL'
          ? t('my.noDays')
          : filter === 'LATE'
          ? t('att.noLate')
          : filter === 'ABSENT' || filter === 'MISSED'
          ? t('att.noMissed')
          : t('my.noneOfThese')
      }
      onOpen={openDay}
      openLabel={t('att.openDay')}
      actions={[
        {
          label: t('att.askCorrection'),
          ariaLabel: (d) => t('att.askCorrectionFor', { date: dateLabel(d) }),
          show: correctable,
          onPress: askCorrection,
          inline: 'outline'
        }
      ]}
      pageSize={31}
    />
  );

  // the month's headline: days at work and hours, with the problems to fix
  const summary = (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm text-secondary-fg">
      <span>
        <span className="text-lg font-semibold tabular-nums text-foreground">
          {loading ? '–' : present}
        </span>{' '}
        {t('att.daysPresent')}
      </span>
      <span>
        <span className="text-lg font-semibold tabular-nums text-foreground">
          {loading ? '–' : fmtHours(hours)}
        </span>{' '}
        {t('att.worked')}
      </span>
    </div>
  );

  const fixBanner =
    !loading &&
    !error &&
    toFix > 0 &&
    correctionId !== null &&
    filter === 'ALL' ? (
      <div className="flex flex-col gap-2 rounded-xl bg-danger-soft px-3 py-2.5 text-sm text-danger-text sm:flex-row sm:items-center sm:justify-between">
        <span className="flex items-start gap-2">
          <Warning2
            size={18}
            color="currentColor"
            className="mt-px shrink-0"
            aria-hidden
          />
          {t(toFix === 1 ? 'att.toFixOne' : 'att.toFix', { n: toFix })}
        </span>
        <Button
          variant="secondary"
          size="sm"
          className="shrink-0 self-start sm:self-auto"
          onClick={() => {
            setFilter(counts.MISSED ? 'MISSED' : 'ABSENT');
            setView('list');
          }}
        >
          <Edit2 size={16} color="currentColor" aria-hidden />
          {t('att.showToFix')}
        </Button>
      </div>
    ) : null;

  const viewToggle = (
    <div
      role="group"
      aria-label={t('att.view')}
      className="inline-flex shrink-0 rounded-lg bg-gray-100 p-1 dark:bg-white/5"
    >
      {(['calendar', 'list'] as View[]).map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={view === v}
          onClick={() => setView(v)}
          className={cn(
            'inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            view === v
              ? 'bg-background text-foreground shadow-sm dark:bg-gray-800'
              : 'text-secondary-fg'
          )}
        >
          {v === 'calendar' ? (
            <Grid2 size={16} color="currentColor" aria-hidden />
          ) : (
            <RowVertical size={16} color="currentColor" aria-hidden />
          )}
          {v === 'calendar' ? t('att.calendar') : t('att.list')}
        </button>
      ))}
    </div>
  );

  return (
    <PageShell width="full">
      <PageHeader
        icon={<CalendarTick size={22} color="currentColor" variant="Bold" />}
        title={t('nav.attendance')}
        subtitle={t('my.attSubtitle')}
      />

      {/* computers: today and the month calendar side by side, the days below at full width */}
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
        <TodayHero today={todayRow} />
        {phone === false && (
          <Card className="p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              {stepper}
              {summary}
            </div>
            {error ? (
              <ErrorState compact message={error} onRetry={() => load()} />
            ) : (
              calendar
            )}
          </Card>
        )}
      </div>

      {/* the month */}
      <section aria-label={monthLabel} className="min-w-0 space-y-3">
        {phone && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              {stepper}
              {viewToggle}
            </div>
            {summary}
          </>
        )}
        <StatusTabs
          label={t('my.result')}
          options={statusOptions}
          value={filter}
          onChange={setFilter}
        />
        {fixBanner}
        {phone && view === 'calendar' ? (
          <Card className="p-3">
            {error ? (
              <ErrorState compact message={error} onRetry={() => load()} />
            ) : (
              calendar
            )}
          </Card>
        ) : (
          list
        )}
      </section>

      <DayDetail
        open={detail.open}
        day={detail.day}
        today={today}
        now={now}
        onClose={() => setDetail((s) => ({ ...s, open: false }))}
        correctionAvailable={correctionId !== null}
        onCorrect={askCorrection}
      />
      <NewFormRequest
        open={!!correction}
        formId={correction?.formId}
        prefill={correction?.values}
        onClose={() => setCorrection(null)}
        onSent={() => load(true)}
      />
    </PageShell>
  );
}
