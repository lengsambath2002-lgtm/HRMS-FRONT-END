'use client';
/**
 * One person's attendance day by day (/admin/attms/{loginId}?from&to), opened from Team attendance.
 * Same look as My attendance and Team attendance: header with the person and a back link (to Team
 * attendance with the same dates), totals for the period, the one strong filter (All / Late / Left
 * early / Missed / Absent / Leave), quiet period and lateness selects, then the days (cards on phones,
 * a table on computers). HR admins can correct a day's work hours and punches (UpdateWorkHoursModal).
 * Data: GET team/attendance/daily?loginId&startDate&endDate&filter (filter = the lateness select).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Note } from 'iconsax-react';
import { RootState } from '@/app/service/Redux/store/store';
import { getUserAttendanceDetail } from '@/features/attendance/api/attendances';
import UpdateWorkHoursModal from '@/features/schedule/components/UpdateWorkHoursModal';
import PageShell from '@/components/layout/PageShell';
import PageHeader from '@/components/management/PageHeader';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { FormField } from '@/components/ui/form-field';
import ExportButton from '@/features/attendance/components/ExportButton';
import FilterSheet, {
  FilterGroup
} from '@/features/requests/components/FilterSheet';
import { StatusTabs } from '@/features/requests/components/requestRows';
import { downloadExcel } from '@/lib/api/excel';
import { getApiErrorMessage } from '@/lib/dateRangeUtils';
import { usePhone } from '@/lib/device';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { TONE_CLASSES } from '@/lib/ui/status';
import {
  fmtDay,
  fmtRange,
  fmtWeekday,
  isoDay,
  parseDay
} from '@/lib/listFormat';
import { cn } from '@/lib/utils';
import {
  type AttDay,
  type DayKind,
  KIND_TONE,
  appNow,
  awayOnLeave,
  dayKind,
  durationMinutes,
  fmtHours,
  isOff,
  punched,
  workedMinutes
} from '../dayStatus';
import { DayTagList, KindIcon, PunchTime, TotalsGrid } from './dayParts';

type Filter = 'ALL' | 'LATE' | 'EARLY' | 'MISSED' | 'ABSENT' | 'LEAVE';
type Period = 'thisMonth' | 'lastMonth' | 'last30' | 'custom';
type Lateness = 'ALL' | 'LT15' | '15TO60' | 'GT60' | 'MISS_BOTH';

const IS: Record<
  Exclude<Filter, 'ALL'>,
  (d: AttDay, today: string) => boolean
> = {
  LATE: (d) => d.lateIn === 1 && !isOff(d),
  EARLY: (d) => d.earlyOut === 1 && !isOff(d),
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

function periodRange(p: Exclude<Period, 'custom'>): [string, string] {
  const n = appNow();
  const y = n.getFullYear(),
    m = n.getMonth();
  if (p === 'lastMonth')
    return [isoDay(new Date(y, m - 1, 1)), isoDay(new Date(y, m, 0))];
  if (p === 'last30')
    return [isoDay(new Date(y, m, n.getDate() - 29)), isoDay(n)];
  return [isoDay(new Date(y, m, 1)), isoDay(n)];
}

export default function AttendanceDetail({
  param,
  initialDateRange
}: {
  param: { empl_id: string };
  initialDateRange?: { from: Date | undefined; to: Date | undefined };
}) {
  const phone = usePhone();
  const { t, lang } = useI18n();
  const loginId = param?.empl_id ? decodeURIComponent(param.empl_id) : '';
  const today = isoDay(appNow());

  // the dates Team attendance showed (the back link returns to them)
  const urlFrom = initialDateRange?.from ? isoDay(initialDateRange.from) : '';
  const urlTo = initialDateRange?.to ? isoDay(initialDateRange.to) : '';
  const backLink =
    urlFrom && urlTo
      ? `/admin/attms?from=${urlFrom}&to=${urlTo}`
      : '/admin/attms';

  // what this page shows first: those dates, or the month around a single day, or this month
  const [initial] = useState<{ period: Period; from: string; to: string }>(
    () => {
      if (urlFrom && urlTo && urlFrom !== urlTo) {
        const hit = (['thisMonth', 'lastMonth', 'last30'] as const).find(
          (p) => {
            const [a, b] = periodRange(p);
            return a === urlFrom && b === urlTo;
          }
        );
        return { period: hit ?? 'custom', from: urlFrom, to: urlTo };
      }
      if (urlFrom) {
        const d = parseDay(urlFrom)!;
        const last = isoDay(new Date(d.getFullYear(), d.getMonth() + 1, 0));
        const from = isoDay(new Date(d.getFullYear(), d.getMonth(), 1));
        const to = last < today ? last : today;
        const [a, b] = periodRange('thisMonth');
        return {
          period: from === a && to === b ? 'thisMonth' : 'custom',
          from,
          to
        };
      }
      const [a, b] = periodRange('thisMonth');
      return { period: 'thisMonth', from: a, to: b };
    }
  );
  const [period, setPeriod] = useState<Period>(initial.period);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [lateness, setLateness] = useState<Lateness>('ALL');
  const [filter, setFilter] = useState<Filter>('ALL');
  const [rows, setRows] = useState<AttDay[]>([]);
  const [hiddenOff, setHiddenOff] = useState(0);
  const [loading, setLoading] = useState(true);
  // a failed load is shown inline with Retry (the message is the server's, or a translated default)
  const [loadError, setLoadError] = useState<string | null>(null);
  const [person, setPerson] = useState<{
    name: string;
    id: string;
    dept: string;
  }>({
    name: '',
    id: '',
    dept: ''
  });
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [selectedAttendance, setSelectedAttendance] = useState<any>(null);

  const reduxUserRoles = useSelector(
    (state: RootState) => state.usersLMS.userRole
  );
  const isAdmin = !!reduxUserRoles && reduxUserRoles.includes('HR_ADMIN');

  const fetchData = useCallback(
    async (quiet = false) => {
      if (!loginId || !from || !to || from > to) return;
      if (!quiet) setLoading(true);
      setLoadError(null);
      try {
        const response = await getUserAttendanceDetail({
          loginId: String(loginId),
          startDate: from,
          endDate: to,
          filter: lateness === 'ALL' ? undefined : lateness
        });
        const all: AttDay[] = response?.data?.payload || [];
        // weekends and holidays without a check-in are left out (said under the list when that empties it)
        const kept = all
          .filter(
            (d) =>
              d?.date && (!(d.dayName === 'WEEKEND' || d.holiday) || punched(d))
          )
          .sort((a, b) => b.date.localeCompare(a.date));
        setRows(kept);
        setHiddenOff(all.length - kept.length);
        // the name comes with every row, hidden ones too: show it even when the list is empty
        if (all.length)
          setPerson({
            name: all[0]?.fullName || '',
            id: all[0]?.internalId || '',
            dept: all[0]?.departmentName || ''
          });
      } catch (error: any) {
        setRows([]);
        setLoadError(getApiErrorMessage(error, ''));
      } finally {
        setLoading(false);
      }
    },
    [loginId, from, to, lateness]
  );
  useEffect(() => {
    const id = setTimeout(() => fetchData(), 250);
    return () => clearTimeout(id);
  }, [fetchData]);

  const choosePeriod = (p: Period) => {
    setPeriod(p);
    if (p !== 'custom') {
      const [a, b] = periodRange(p);
      setFrom(a);
      setTo(b);
    }
  };

  const counts = useMemo(() => {
    const c: Record<Filter, number> = {
      ALL: rows.length,
      LATE: 0,
      EARLY: 0,
      MISSED: 0,
      ABSENT: 0,
      LEAVE: 0
    };
    rows.forEach((d) =>
      (Object.keys(IS) as Exclude<Filter, 'ALL'>[]).forEach((k) => {
        if (IS[k](d, today)) c[k] += 1;
      })
    );
    return c;
  }, [rows, today]);
  const present = rows.filter(
    (d) => !isOff(d) && punched(d) && !awayOnLeave(d)
  ).length;
  const hours = rows.reduce(
    (s, d) => s + (workedMinutes(d, today, appNow()) ?? 0),
    0
  );
  const shown = useMemo(
    () => (filter === 'ALL' ? rows : rows.filter((d) => IS[filter](d, today))),
    [rows, filter, today]
  );

  const dateLabel = (d: AttDay) =>
    `${fmtWeekday(d.date, lang)} ${fmtDay(d.date, lang)}`;
  const inHint = (d: AttDay) =>
    d.lateIn === 1 && !isOff(d)
      ? t('att.lateBy', { m: durationMinutes(d.lateTime) })
      : undefined;
  const outHint = (d: AttDay) =>
    d.earlyOut === 1 && !isOff(d)
      ? t('att.earlyBy', { m: durationMinutes(d.earlyOutTime) })
      : undefined;
  const note = (d: AttDay) =>
    d.holiday
      ? t('team.d.holiday', { name: d.holiday })
      : d.reason || d.expDay || '';

  const columns: Column<AttDay>[] = [
    {
      key: 'card',
      header: t('team.d.date'),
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
                {t('team.d.checkIn')}
              </div>
              <PunchTime time={d.checkIn} hint={inHint(d)} />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">
                {t('team.d.checkOut')}
              </div>
              <PunchTime time={d.checkOut} hint={outHint(d)} />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">
                {t('att.hours')}
              </div>
              <span className="tabular-nums text-foreground">
                {fmtHours(workedMinutes(d, today, appNow()))}
              </span>
            </div>
          </div>
          {note(d) && (
            <p className="line-clamp-2 text-xs text-muted-foreground">
              {note(d)}
            </p>
          )}
        </div>
      )
    },
    {
      key: 'date',
      header: t('team.d.date'),
      phone: 'hide',
      cell: (d) => (
        <div className="whitespace-nowrap">
          <div
            className={cn(
              'font-medium',
              d.dayName === 'WEEKEND'
                ? 'text-muted-foreground'
                : 'text-foreground'
            )}
          >
            {dateLabel(d)}
          </div>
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
      header: t('team.d.checkIn'),
      phone: 'hide',
      cell: (d) => <PunchTime time={d.checkIn} hint={inHint(d)} />
    },
    {
      key: 'out',
      header: t('team.d.checkOut'),
      phone: 'hide',
      cell: (d) => <PunchTime time={d.checkOut} hint={outHint(d)} />
    },
    {
      key: 'hours',
      header: t('att.hours'),
      phone: 'hide',
      className: 'whitespace-nowrap tabular-nums',
      cell: (d) => fmtHours(workedMinutes(d, today, appNow()))
    },
    {
      key: 'result',
      header: t('my.result'),
      phone: 'hide',
      cell: (d) => <DayTagList d={d} today={today} />
    },
    {
      key: 'remark',
      header: t('team.d.remark'),
      phone: 'hide',
      wideOnly: true,
      className: 'max-w-[220px] truncate text-muted-foreground',
      cell: (d) => note(d) || '—'
    }
  ];

  const handleDownload = () => {
    const downloadData = shown.map((item) => ({
      [t('review.employee')]: item.fullName || person.name || '-',
      [t('team.d.date')]: item.date || '-',
      [t('team.d.workTime')]:
        item.startTime && item.endTime
          ? `${item.startTime.slice(0, 5)}~${item.endTime.slice(0, 5)}`
          : '-',
      [t('team.d.checkIn')]: item.checkIn || '-',
      [t('team.d.checkOut')]: item.checkOut || '-',
      [t('att.hours')]: fmtHours(workedMinutes(item, today, appNow())),
      [t('team.d.lateIn')]: item.lateIn ?? '-',
      [t('team.d.missIn')]: item.missIn ?? '-',
      [t('team.d.earlyOut')]: item.earlyOut ?? '-',
      [t('team.d.missOut')]: item.missOut ?? '-',
      [t('team.d.lateTime')]:
        item.lateTime === '00:00:00' ? '-' : item.lateTime || '-',
      [t('team.d.earlyOutTime')]:
        item.earlyOutTime === '00:00:00' ? '-' : item.earlyOutTime || '-',
      [t('team.d.remark')]: note(item)
    }));
    downloadExcel(
      downloadData,
      `Attendance_${person.name || loginId}_${from}~${to}.xlsx`
    );
  };

  const handleUpdateWorkHours = (a: AttDay) => {
    setSelectedAttendance({
      id: a.id,
      date: a.date,
      fullName: a.fullName,
      startTime: a.startTime,
      endTime: a.endTime,
      scanTimeIn: a.scanTimeIn ?? a.checkIn,
      scanTimeOut: a.scanTimeOut ?? a.checkOut
    });
    setIsUpdateModalOpen(true);
  };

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

  const periodSelect = (
    <NativeSelect
      aria-label={t('team.d.period')}
      value={period}
      onChange={(e) => choosePeriod(e.target.value as Period)}
      wrapperClassName="min-w-0 sm:w-44"
    >
      <option value="thisMonth">{t('team.p.thisMonth')}</option>
      <option value="lastMonth">{t('team.p.lastMonth')}</option>
      <option value="last30">{t('att.last30')}</option>
      <option value="custom">{t('team.p.custom')}</option>
    </NativeSelect>
  );
  const latenessSelect = (
    <NativeSelect
      aria-label={t('team.d.lateness')}
      value={lateness}
      onChange={(e) => setLateness(e.target.value as Lateness)}
      wrapperClassName="min-w-0 sm:w-48"
    >
      <option value="ALL">{t('att.anyLateness')}</option>
      <option value="LT15">{t('team.d.lt.m5_15')}</option>
      <option value="15TO60">{t('team.d.lt.m15_60')}</option>
      <option value="GT60">{t('team.d.lt.gt60')}</option>
      <option value="MISS_BOTH">{t('team.d.lt.miss')}</option>
    </NativeSelect>
  );
  const customDates =
    period === 'custom' ? (
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-end">
        <FormField label={t('team.from')} className="sm:w-44">
          <Input
            type="date"
            value={from}
            max={to}
            onChange={(e) => e.target.value && setFrom(e.target.value)}
          />
        </FormField>
        <FormField label={t('team.to')} className="sm:w-44">
          <Input
            type="date"
            value={to}
            min={from}
            max={today}
            onChange={(e) => e.target.value && setTo(e.target.value)}
          />
        </FormField>
      </div>
    ) : null;

  const title = person.name
    ? person.id
      ? `${person.name} (${person.id})`
      : person.name
    : loginId;

  return (
    <PageShell width="full">
      <PageHeader
        icon={<Note size={22} color="currentColor" variant="Bold" />}
        title={title || t('nav.attms')}
        subtitle={[person.dept, fmtRange(from, to, lang)]
          .filter(Boolean)
          .join(' · ')}
        back={{ href: backLink, label: t('nav.attms') }}
        actions={
          // Excel is a computer task: not on phones
          phone ? undefined : (
            <ExportButton onClick={handleDownload} disabled={!shown.length} />
          )
        }
      />

      <TotalsGrid
        label={t('att.totalsFor', { period: fmtRange(from, to, lang) })}
        loading={loading}
        items={[
          {
            key: 'present',
            label: t('att.present'),
            value: present,
            icon: 'onTime'
          },
          {
            key: 'late',
            label: t('my.late'),
            value: counts.LATE,
            icon: 'late'
          },
          {
            key: 'early',
            label: t('my.early'),
            value: counts.EARLY,
            icon: 'early'
          },
          {
            key: 'missed',
            label: t('my.missed'),
            value: counts.MISSED,
            icon: 'missOut'
          },
          {
            key: 'absent',
            label: t('att.kind.absent'),
            value: counts.ABSENT,
            icon: 'absent'
          },
          {
            key: 'hours',
            label: t('att.hours'),
            value: fmtHours(hours),
            icon: 'working'
          }
        ]}
      />

      <section aria-label={t('req.filters')} className="space-y-3">
        <StatusTabs
          label={t('team.d.status')}
          options={statusOptions}
          value={filter}
          onChange={setFilter}
        />
        <div className="hidden flex-wrap items-end gap-2 md:flex">
          {periodSelect}
          {customDates}
          {latenessSelect}
        </div>
        <div className="flex justify-end md:hidden">
          <FilterSheet
            active={
              (period !== 'thisMonth' ? 1 : 0) + (lateness !== 'ALL' ? 1 : 0)
            }
          >
            <FilterGroup label={t('team.d.period')}>
              <div className="[&>div]:w-full">{periodSelect}</div>
            </FilterGroup>
            {customDates}
            <FilterGroup label={t('team.d.lateness')}>
              <div className="[&>div]:w-full">{latenessSelect}</div>
            </FilterGroup>
          </FilterSheet>
        </div>
      </section>

      <ResponsiveList
        rows={shown}
        columns={columns}
        rowKey={(d) => `${d.date}-${d.id ?? ''}`}
        loading={loading}
        error={loadError !== null ? loadError || t('team.d.loadFailed') : null}
        onRetry={() => fetchData()}
        empty={
          rows.length === 0 && hiddenOff > 0
            ? t('my.emptyPeriod')
            : t('team.d.noResults')
        }
        emptyHint={
          rows.length === 0 && hiddenOff > 0 ? t('my.offHidden') : undefined
        }
        actions={
          isAdmin
            ? [
                {
                  label: t('team.d.edit'),
                  ariaLabel: (d) => t('team.d.editFor', { date: d.date }),
                  onPress: handleUpdateWorkHours
                }
              ]
            : []
        }
        pageSize={31}
      />

      <UpdateWorkHoursModal
        isOpen={isUpdateModalOpen}
        onClose={() => {
          setIsUpdateModalOpen(false);
          setSelectedAttendance(null);
        }}
        attendanceData={selectedAttendance}
        onSuccess={() => fetchData(true)}
      />
    </PageShell>
  );
}
