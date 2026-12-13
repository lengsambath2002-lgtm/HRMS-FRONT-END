'use client';
/**
 * My attendance: one row per working day of a month with check-in and check-out, and what counted as
 * late, leaving early or missed. Cards on phones, a table on larger screens.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePhone } from '@/lib/device';
import { CalendarTick } from 'iconsax-react';
import toast from 'react-hot-toast';
import PageHeader from '@/components/management/PageHeader';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { FilterChips, PeriodStepper } from '@/components/lists/ListControls';
import { attendancesByUser } from '@/features/attendance/api/attendances';
import { usePunch } from '@/features/attendance/hooks/usePunch';
import { errorMessage } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import {
  fmtDay,
  fmtMonth,
  fmtTime,
  fmtWeekday,
  isoDay
} from '@/lib/listFormat';

type Day = {
  date: string;
  startTime?: string;
  endTime?: string;
  checkIn?: string | null;
  checkOut?: string | null;
  lateIn?: number;
  missIn?: number;
  earlyOut?: number;
  missOut?: number;
  lateTime?: string;
  earlyOutTime?: string;
  expDay?: string;
  reason?: string;
  dayName?: string;
  holiday?: string;
};
type Filter = 'ALL' | 'LATE' | 'EARLY' | 'MISSED';

const minutes = (t?: string) => {
  const m = /^(\d+):(\d+)(?::(\d+))?/.exec(t || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : 0;
};

type Punch = { key: string; tone: 'ok' | 'warn' | 'bad' | 'none'; m?: number };

/**
 * Status of one punch. Working days use the backend's flags (they also know about half-day leave);
 * on a weekend or holiday nothing is counted, so the times are just compared with the schedule.
 */
function inStatus(d: Day, off: boolean): Punch | null {
  if (!d.checkIn) {
    return !off && d.missIn === 1 ? { key: 'my.missedIn', tone: 'bad' } : null;
  }
  if (!off) {
    if (d.missIn === 1) return { key: 'my.missed', tone: 'bad' };
    if (d.lateIn === 1)
      return { key: 'my.lateBy', tone: 'warn', m: minutes(d.lateTime) };
    return { key: 'my.onTime', tone: 'ok' };
  }
  if (!d.startTime) return null;
  const late = minutes(d.checkIn) - minutes(d.startTime);
  return late > 1
    ? { key: 'my.lateBy', tone: 'warn', m: late }
    : { key: 'my.onTime', tone: 'ok' };
}

function outStatus(d: Day, off: boolean, today: boolean): Punch | null {
  if (!d.checkOut) {
    if (today) return d.checkIn ? { key: 'my.notYet', tone: 'none' } : null;
    return !off && d.missOut === 1
      ? { key: 'my.missedOut', tone: 'bad' }
      : null;
  }
  if (!off) {
    if (d.missOut === 1) return { key: 'my.missed', tone: 'bad' };
    if (d.earlyOut === 1)
      return { key: 'my.earlyBy', tone: 'warn', m: minutes(d.earlyOutTime) };
    return { key: 'my.onTime', tone: 'ok' };
  }
  if (!d.endTime) return null;
  const early = minutes(d.endTime) - minutes(d.checkOut);
  return early > 0
    ? { key: 'my.earlyBy', tone: 'warn', m: early }
    : { key: 'my.onTime', tone: 'ok' };
}

const PUNCH_TONE: Record<Punch['tone'], string> = {
  ok: 'bg-green-50 text-green-700 dark:bg-green-500/15 dark:text-green-300',
  warn: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
  bad: 'bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  none: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'
};

function PunchCell({
  time,
  status
}: {
  time?: string | null;
  status: Punch | null;
}) {
  const { t } = useI18n();
  return (
    <span className="inline-flex items-center gap-1.5">
      {time ? fmtTime(time) : <span className="text-gray-400">—</span>}
      {status && (
        <span
          className={`rounded-full px-1.5 py-0.5 text-[11px] font-medium leading-none ${
            PUNCH_TONE[status.tone]
          }`}
        >
          {status.key === 'my.lateBy'
            ? `${t('my.late')} ${t('my.lateBy', { m: status.m ?? 0 })}`
            : status.key === 'my.earlyBy'
            ? `${t('my.early')} ${t('my.earlyBy', { m: status.m ?? 0 })}`
            : t(status.key)}
        </span>
      )}
    </span>
  );
}

export default function MyAttendancePage() {
  const phone = usePhone(); // checking in is done from the phone
  const { t, lang } = useI18n();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [rows, setRows] = useState<Day[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('ALL');

  const isThisMonth = ym.y === now.getFullYear() && ym.m === now.getMonth();

  // quiet: refresh in place (after a punch, or every 30 s) without the loading state
  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      try {
        const start = new Date(ym.y, ym.m, 1);
        const last = new Date(ym.y, ym.m + 1, 0);
        const end = isThisMonth ? new Date() : last; // the future has nothing to show
        const r: any = await attendancesByUser({
          startDate: isoDay(start),
          endDate: isoDay(end)
        });
        const p = r?.data?.payload;
        const list: Day[] = Array.isArray(p) ? p : p?.attendance ?? [];
        // weekends and holidays only matter when the person actually punched
        setRows(
          list.filter((d) => {
            const off = d.dayName === 'WEEKEND' || !!d.holiday;
            return !off || d.checkIn || d.checkOut;
          })
        );
      } catch (e) {
        if (quiet) return; // keep what is shown; the next refresh tries again
        setRows([]);
        toast.error(t('list.loadFailed', { msg: errorMessage(e) }));
      } finally {
        setLoading(false);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [ym.y, ym.m, t]
  );

  useEffect(() => {
    load();
  }, [load]);

  // Live: show a check-in or check-out made with the Scan button straight away...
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

  const isLate = (d: Day) => d.lateIn === 1;
  const isEarly = (d: Day) => d.earlyOut === 1;
  const isMissed = (d: Day) => d.missIn === 1 || d.missOut === 1;
  const excused = (d: Day) => !!d.expDay || !!d.holiday;
  // days nothing is counted on: weekends, holidays and excused days
  const offDay = (d: Day) => d.dayName === 'WEEKEND' || excused(d);
  const todayIso = isoDay(now);

  const counts = useMemo(
    () => ({
      ALL: rows.length,
      LATE: rows.filter(isLate).length,
      EARLY: rows.filter(isEarly).length,
      MISSED: rows.filter((d) => isMissed(d) && !excused(d)).length
    }),
    [rows]
  );

  const shown = useMemo(() => {
    const f =
      filter === 'LATE'
        ? rows.filter(isLate)
        : filter === 'EARLY'
        ? rows.filter(isEarly)
        : filter === 'MISSED'
        ? rows.filter((d) => isMissed(d) && !excused(d))
        : rows;
    return f.slice().sort((a, b) => b.date.localeCompare(a.date));
  }, [rows, filter]);

  const columns: Column<Day>[] = [
    {
      key: 'date',
      header: t('my.date'),
      phone: 'title',
      cell: (d) => (
        <span className="whitespace-nowrap font-medium text-gray-900 dark:text-white">
          {fmtWeekday(d.date, lang)} {fmtDay(d.date, lang)}
        </span>
      )
    },
    {
      key: 'schedule',
      header: t('my.schedule'),
      className: 'whitespace-nowrap text-gray-500',
      cell: (d) => `${fmtTime(d.startTime)} – ${fmtTime(d.endTime)}`
    },
    {
      key: 'in',
      header: t('my.checkIn'),
      className: 'whitespace-nowrap',
      cell: (d) => (
        <PunchCell time={d.checkIn} status={inStatus(d, offDay(d))} />
      )
    },
    {
      key: 'out',
      header: t('my.checkOut'),
      className: 'whitespace-nowrap',
      cell: (d) => (
        <PunchCell
          time={d.checkOut}
          status={outStatus(d, offDay(d), d.date === todayIso)}
        />
      )
    },
    {
      key: 'result',
      header: t('my.result'),
      phone: 'aside',
      cell: (d) => <DayResult d={d} />
    },
    {
      key: 'note',
      header: t('my.note'),
      className: 'max-w-[220px] truncate text-gray-500',
      cell: (d) => d.holiday || d.reason || d.expDay || '—'
    }
  ];

  const step = (delta: number) =>
    setYm(({ y, m }) => {
      const d = new Date(y, m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      <PageHeader
        icon={<CalendarTick size={22} color="#596AF4" variant="Bold" />}
        title={t('nav.attendance')}
        subtitle={t('my.attSubtitle')}
        actions={
          <>
            {/* checking in is the Scan button in the tab bar */}
            <span />
            {phone && (
              <PeriodStepper
                label={fmtMonth(ym.y, ym.m, lang)}
                onPrev={() => step(-1)}
                onNext={() => step(1)}
                nextDisabled={isThisMonth}
              />
            )}
          </>
        }
      />

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <FilterChips
          label={t('my.result')}
          value={filter}
          onChange={setFilter}
          options={[
            { key: 'ALL', label: t('my.allDays'), count: counts.ALL },
            { key: 'LATE', label: t('my.late'), count: counts.LATE },
            { key: 'EARLY', label: t('my.early'), count: counts.EARLY },
            { key: 'MISSED', label: t('my.missed'), count: counts.MISSED }
          ]}
        />
        {!phone && (
          <PeriodStepper
            label={fmtMonth(ym.y, ym.m, lang)}
            onPrev={() => step(-1)}
            onNext={() => step(1)}
            nextDisabled={isThisMonth}
          />
        )}
      </div>

      <ResponsiveList
        rows={shown}
        columns={columns}
        rowKey={(d) => d.date}
        loading={loading}
        empty={filter === 'ALL' ? t('my.noDays') : t('my.noneOfThese')}
        pageSize={31}
      />
    </div>
  );
}

function DayResult({ d }: { d: Day }) {
  const { t } = useI18n();
  const tags: { label: string; cls: string }[] = [];
  if (d.holiday)
    tags.push({ label: t('my.holiday'), cls: 'bg-violet-50 text-violet-700' });
  else if (d.expDay)
    tags.push({ label: t('my.excused'), cls: 'bg-sky-50 text-sky-700' });
  // weekends are not checked for late or early, so "On time" would be misleading
  else if (d.dayName === 'WEEKEND')
    tags.push({
      label: t('my.weekend'),
      cls: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'
    });
  else {
    if (d.missIn === 1 && d.missOut === 1)
      tags.push({ label: t('my.absent'), cls: 'bg-red-50 text-red-700' });
    else {
      if (d.missIn === 1)
        tags.push({ label: t('my.missedIn'), cls: 'bg-red-50 text-red-700' });
      if (d.missOut === 1)
        tags.push({ label: t('my.missedOut'), cls: 'bg-red-50 text-red-700' });
    }
    if (d.lateIn === 1)
      tags.push({ label: t('my.late'), cls: 'bg-amber-50 text-amber-700' });
    if (d.earlyOut === 1)
      tags.push({ label: t('my.early'), cls: 'bg-amber-50 text-amber-700' });
  }
  if (!tags.length)
    tags.push({ label: t('my.onTime'), cls: 'bg-green-50 text-green-700' });
  return (
    <span className="flex flex-wrap justify-end gap-1 md:justify-start">
      {tags.map((x) => (
        <span
          key={x.label}
          className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${x.cls}`}
        >
          {x.label}
        </span>
      ))}
    </span>
  );
}
