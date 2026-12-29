'use client';
/**
 * Team attendance (HR and managers; desktop first, works on phones).
 *
 * One day (Today by default): who is in, late, absent, on leave or not checked in yet. The summary
 * strip is the page's one strong filter (StatusTabs, like Approvals); the table shows check-in,
 * check-out, hours and the status, problems first. A longer period: per-person totals (late, left
 * early, no check-in, no check-out) with the same strip (Late / Left early / Missed punch / No issues).
 * Search, department and period are quiet controls (a Filters sheet on phones). Opening a person goes
 * to their day-by-day page (/admin/attms/{loginId}?from&to), whose back link returns here.
 *
 * Data: GET team/attendance/ledger (people in scope + period totals); for one day also each person's
 * GET team/attendance/daily for that day (a few at a time; rows fill in as they arrive).
 */
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Note, Refresh2 } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { FormField } from '@/components/ui/form-field';
import { IconButton } from '@/components/ui/icon-button';
import { Skeleton } from '@/components/ui/skeleton';
import { SearchBox } from '@/components/lists/RequestFilters';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import ExportButton from '@/features/attendance/components/ExportButton';
import MachineSyncButton from '@/features/attendance/components/MachineSyncButton';
import FilterSheet, {
  FilterGroup
} from '@/features/requests/components/FilterSheet';
import {
  PersonAvatar,
  StatusTabs
} from '@/features/requests/components/requestRows';
import {
  getNewAttendancesOrganization,
  getUserAttendanceDetail
} from '@/features/attendance/api/attendances';
import { findAllDepartment } from '@/features/org/api/department';
import { downloadExcel } from '@/lib/api/excel';
import { errorMessage } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { usePhone } from '@/lib/device';
import { TONE_CLASSES, type Tone } from '@/lib/ui/status';
import { fmtRange, fmtTime, isoDay } from '@/lib/listFormat';
import { cn } from '@/lib/utils';
import {
  type AttDay,
  type DayKind,
  appNow,
  awayOnLeave,
  durationMinutes,
  fmtHours,
  workedMinutes
} from '../dayStatus';
import { KindIcon, PunchTime } from './dayParts';

type Raw = Record<string, any>;
type Row = {
  loginId: string;
  name: string;
  internalId: string;
  department: string;
  photo?: string | null;
  lateN: number;
  lateSec: number;
  earlyN: number;
  earlySec: number;
  missIn: number;
  missOut: number;
  penalty: number;
  raw: Raw;
};
type Period =
  | 'today'
  | 'yesterday'
  | 'thisWeek'
  | 'thisMonth'
  | 'lastMonth'
  | 'thisYear'
  | 'custom';
/** a longer period */
type RangeFilter = 'all' | 'late' | 'early' | 'missed' | 'clean';
/** one day */
type DayFilter = 'all' | 'in' | 'late' | 'absent' | 'leave' | 'notIn';
/** one person on one day */
type TeamKind =
  | 'loading'
  | 'absent'
  | 'missIn'
  | 'late'
  | 'notIn'
  | 'missOut'
  | 'early'
  | 'leave'
  | 'in'
  | 'done'
  | 'off';

const BUCKETS = ['1_5', '5_15', '15_60', 'Over_60'];
const POOL = 6; // day rows asked at the same time

/** "01:02:03" or "1 day 02:00:00" → seconds */
function seconds(t: unknown) {
  const m = String(t || '').match(/(?:(\d+) days? )?(\d+):(\d+):(\d+)/);
  return m
    ? Number(m[1] || 0) * 86400 +
        Number(m[2]) * 3600 +
        Number(m[3]) * 60 +
        Number(m[4])
    : 0;
}

function toRow(a: Raw): Row {
  const sum = (f: (b: string) => unknown, fn: (v: unknown) => number) =>
    BUCKETS.reduce((s, b) => s + fn(f(b)), 0);
  const num = (v: unknown) => Number(v) || 0;
  return {
    loginId: a.loginId,
    name: a.fullName || a.loginId,
    internalId: a.internalId && a.internalId !== '-' ? a.internalId : '',
    department: a.departmentName || '',
    photo: a.profilePhoto,
    lateN: sum((b) => a[`totLateIn${b}`], num),
    lateSec: sum((b) => a[`totLateTime${b}`], seconds),
    earlyN: sum((b) => a[`totEarlyOut${b}`], num),
    earlySec: sum((b) => a[`totEarlyOutTime${b}`], seconds),
    missIn: num(a.totMissIn),
    missOut: num(a.totMissOut),
    penalty: num(a.totPenalty),
    raw: a
  };
}

/** Period → [from, to] in the company's calendar (UTC+7). */
function rangeOf(p: Period): [string, string] {
  const now = appNow();
  const y = now.getFullYear(),
    m = now.getMonth(),
    d = now.getDate();
  if (p === 'yesterday') {
    const x = isoDay(new Date(y, m, d - 1));
    return [x, x];
  }
  if (p === 'thisWeek') {
    const mon = new Date(y, m, d - ((now.getDay() + 6) % 7));
    return [isoDay(mon), isoDay(now)];
  }
  if (p === 'thisMonth') return [isoDay(new Date(y, m, 1)), isoDay(now)];
  if (p === 'lastMonth')
    return [isoDay(new Date(y, m - 1, 1)), isoDay(new Date(y, m, 0))];
  if (p === 'thisYear') return [isoDay(new Date(y, 0, 1)), isoDay(now)];
  return [isoDay(now), isoDay(now)];
}

const fmtDur = (sec: number) => {
  const h = Math.floor(sec / 3600),
    m = Math.round((sec % 3600) / 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
};

/** What one person's day is, for the one-day view. */
function teamKind(d: AttDay | null | undefined, isToday: boolean): TeamKind {
  if (d === undefined) return 'loading';
  if (d === null) return 'off';
  if (d.holiday || d.dayName === 'WEEKEND' || d.expDay) return 'off';
  if (awayOnLeave(d) && !d.checkOut) return 'leave';
  if (!d.checkIn && !d.checkOut)
    return isToday && d.missIn !== 1 ? 'notIn' : 'absent';
  if (!d.checkIn) return 'missIn';
  if (d.lateIn === 1) return 'late';
  if (d.missOut === 1) return 'missOut';
  if (d.earlyOut === 1) return 'early';
  return d.checkOut ? 'done' : 'in';
}
// problems first
const ORDER: TeamKind[] = [
  'absent',
  'missIn',
  'late',
  'notIn',
  'missOut',
  'early',
  'leave',
  'in',
  'done',
  'loading',
  'off'
];
const TEAM_LOOK: Record<
  Exclude<TeamKind, 'loading'>,
  { icon: DayKind; tone: Tone }
> = {
  absent: { icon: 'absent', tone: 'danger' },
  missIn: { icon: 'missIn', tone: 'danger' },
  late: { icon: 'late', tone: 'warning' },
  notIn: { icon: 'notIn', tone: 'neutral' },
  missOut: { icon: 'missOut', tone: 'danger' },
  early: { icon: 'early', tone: 'warning' },
  leave: { icon: 'leave', tone: 'info' },
  in: { icon: 'working', tone: 'success' },
  done: { icon: 'onTime', tone: 'brand' },
  off: { icon: 'weekend', tone: 'neutral' }
};
const DAY_MATCH: Record<Exclude<DayFilter, 'all'>, TeamKind[]> = {
  in: ['in', 'late', 'done', 'missOut', 'early'],
  late: ['late'],
  absent: ['absent', 'missIn'],
  leave: ['leave'],
  notIn: ['notIn']
};

async function pool<T>(items: T[], size: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  const run = async () => {
    while (i < items.length) await fn(items[i++]);
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, run));
}

export default function TeamAttendance() {
  const { t, lang } = useI18n();
  const phone = usePhone(); // Excel export is a computer task
  const router = useRouter();
  const params = useSearchParams();
  const urlFrom = params.get('from'),
    urlTo = params.get('to');
  const back = !!(urlFrom && urlTo);

  const [period, setPeriod] = useState<Period>(() => {
    if (!back) return 'today';
    const hit = (
      ['today', 'yesterday', 'thisWeek', 'thisMonth', 'lastMonth'] as Period[]
    ).find((p) => rangeOf(p)[0] === urlFrom && rangeOf(p)[1] === urlTo);
    return hit ?? 'custom';
  });
  const [from, setFrom] = useState(urlFrom || rangeOf('today')[0]);
  const [to, setTo] = useState(urlTo || rangeOf('today')[1]);
  const [dept, setDept] = useState('');
  const [depts, setDepts] = useState<
    { code: string; name: string; depth: number }[]
  >([]);
  const [query, setQuery] = useState('');
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>('all');
  const [dayFilter, setDayFilter] = useState<DayFilter>('all');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // bumped after a machine sync or Refresh, to load the new punches
  const [reload, setReload] = useState(0);
  // one-day view: each person's day (undefined = still loading, null = nothing that day)
  const [days, setDays] = useState<Record<string, AttDay | null>>({});
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  // units the people in scope belong to (a manager sees only their own units in the select)
  const scopeUnits = useRef<Set<string> | null>(null);

  const single = from === to;
  const today = isoDay(appNow());
  const isToday = single && from === today;

  useEffect(() => {
    findAllDepartment()
      .then((r: any) => {
        const list: any[] = (r?.data?.payload ?? []).filter(
          (d: any) => d?.departmentCode
        );
        // the org tree in order: a unit, then its teams (indented)
        const kids = new Map<string, any[]>();
        const ids = new Set(list.map((d) => String(d.id)));
        list.forEach((d) => {
          const p =
            d.parentId != null && ids.has(String(d.parentId))
              ? String(d.parentId)
              : '';
          kids.set(p, [...(kids.get(p) ?? []), d]);
        });
        const out: { code: string; name: string; depth: number }[] = [];
        const walk = (p: string, depth: number) =>
          (kids.get(p) ?? [])
            .sort(
              (a, b) =>
                (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
                String(a.name).localeCompare(String(b.name))
            )
            .forEach((d) => {
              out.push({
                code: d.departmentCode,
                name: d.name || d.departmentCode,
                depth
              });
              if (depth < 6) walk(String(d.id), depth + 1);
            });
        walk('', 0);
        setDepts(out);
      })
      .catch(() => {});
  }, []);

  const choosePeriod = (p: Period) => {
    setPeriod(p);
    if (p !== 'custom') {
      const [a, b] = rangeOf(p);
      setFrom(a);
      setTo(b);
    }
  };

  // the people in scope and their totals for the period
  useEffect(() => {
    if (!from || !to || from > to) return;
    let live = true;
    setLoading(true);
    setError(null);
    const timer = setTimeout(() => {
      getNewAttendancesOrganization({
        startDate: from,
        endDate: to,
        dvsn_CD: dept
      })
        .then((r: any) => {
          if (!live) return;
          const list = (r?.data?.payload ?? []).map(toRow);
          setRows(list);
          if (!dept)
            scopeUnits.current = new Set(list.map((x: Row) => x.department));
          setUpdatedAt(appNow());
        })
        .catch((e) => {
          if (!live) return;
          setRows([]);
          // shown inline with Retry instead of an empty list
          setError(t('list.loadFailed', { msg: errorMessage(e) }));
        })
        .finally(() => live && setLoading(false));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [from, to, dept, t, reload]);

  // one day: each person's check-in and check-out (a few at a time, shown as they arrive)
  useEffect(() => {
    setDays({});
    if (!single || loading || error || !rows.length) return;
    let live = true;
    pool(rows, POOL, async (r) => {
      if (!live) return;
      let d: AttDay | null = null;
      try {
        const res: any = await getUserAttendanceDetail({
          loginId: r.loginId,
          startDate: from,
          endDate: from
        });
        const list: AttDay[] = res?.data?.payload ?? [];
        d = list.find((x) => x.date === from) ?? list[0] ?? null;
      } catch {
        d = null;
      }
      if (live) setDays((s) => ({ ...s, [r.loginId]: d }));
    });
    return () => {
      live = false;
    };
  }, [rows, single, from, loading, error]);

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? rows.filter((r) =>
          [r.name, r.loginId, r.internalId, r.department].some((v) =>
            v.toLowerCase().includes(q)
          )
        )
      : rows;
  }, [rows, query]);

  // ---------------------------------------------------------------- one day
  const kindOf = useCallback(
    (r: Row) => teamKind(days[r.loginId], isToday),
    [days, isToday]
  );
  const dayCount = (f: DayFilter) =>
    f === 'all'
      ? searched.length
      : searched.filter((r) => DAY_MATCH[f].includes(kindOf(r))).length;
  const pending = single && searched.some((r) => kindOf(r) === 'loading');

  // ---------------------------------------------------------------- a period
  const is = {
    late: (r: Row) => r.lateN > 0,
    early: (r: Row) => r.earlyN > 0,
    missed: (r: Row) => r.missIn + r.missOut > 0,
    clean: (r: Row) => !r.lateN && !r.earlyN && !r.missIn && !r.missOut
  };
  const rangeCount = (f: RangeFilter) =>
    f === 'all' ? searched.length : searched.filter(is[f]).length;

  const shown = useMemo(() => {
    if (single) {
      const list =
        dayFilter === 'all'
          ? searched
          : searched.filter((r) => DAY_MATCH[dayFilter].includes(kindOf(r)));
      return list
        .slice()
        .sort(
          (a, b) =>
            ORDER.indexOf(kindOf(a)) - ORDER.indexOf(kindOf(b)) ||
            a.name.localeCompare(b.name)
        );
    }
    return (rangeFilter === 'all' ? searched : searched.filter(is[rangeFilter]))
      .slice()
      .sort(
        (a, b) =>
          b.penalty - a.penalty ||
          b.missIn + b.missOut - (a.missIn + a.missOut) ||
          b.lateN - a.lateN ||
          a.name.localeCompare(b.name)
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searched, single, dayFilter, rangeFilter, kindOf]);

  const who = (r: Row, size = 36) => (
    <div className="flex min-w-0 items-center gap-3">
      <PersonAvatar name={r.name} photo={r.photo} size={size} />
      <div className="min-w-0">
        <div className="font-medium text-foreground">{r.name}</div>
        <div className="line-clamp-1 text-xs font-normal text-muted-foreground">
          {[r.department, r.internalId].filter(Boolean).join(' · ') ||
            r.loginId}
        </div>
      </div>
    </div>
  );

  const TeamBadge = ({ k }: { k: TeamKind }) =>
    k === 'loading' ? (
      <Skeleton className="h-6 w-20 rounded-full" />
    ) : (
      <Badge
        tone={TEAM_LOOK[k].tone}
        icon={<KindIcon kind={TEAM_LOOK[k].icon} size={13} />}
        nowrap
      >
        {t(`att.team.k.${k}`)}
      </Badge>
    );

  const inCell = (r: Row) => {
    const d = days[r.loginId];
    if (d === undefined) return <Skeleton className="h-4 w-12" />;
    return (
      <PunchTime
        time={d?.checkIn}
        hint={
          d?.lateIn === 1
            ? t('att.lateBy', { m: durationMinutes(d.lateTime) })
            : undefined
        }
      />
    );
  };
  const outCell = (r: Row) => {
    const d = days[r.loginId];
    if (d === undefined) return <Skeleton className="h-4 w-12" />;
    return (
      <PunchTime
        time={d?.checkOut}
        hint={
          d?.earlyOut === 1
            ? t('att.earlyBy', { m: durationMinutes(d.earlyOutTime) })
            : d?.missOut === 1 && d.checkIn
            ? t('my.missedOut')
            : undefined
        }
        hintTone={d?.missOut === 1 ? 'danger' : 'warning'}
      />
    );
  };
  const hoursOf = (r: Row) => {
    const d = days[r.loginId];
    return d ? workedMinutes(d, today, appNow()) : null;
  };

  const dayColumns: Column<Row>[] = [
    {
      key: 'card',
      header: t('review.employee'),
      phone: 'title',
      phoneOnly: true,
      cell: (r) => (
        <div className="space-y-3 font-normal">
          <div className="flex items-start justify-between gap-2">
            {who(r, 40)}
            <TeamBadge k={kindOf(r)} />
          </div>
          <div className="grid grid-cols-3 gap-2 text-sm">
            <div>
              <div className="text-xs text-muted-foreground">
                {t('my.checkIn')}
              </div>
              {inCell(r)}
            </div>
            <div>
              <div className="text-xs text-muted-foreground">
                {t('my.checkOut')}
              </div>
              {outCell(r)}
            </div>
            <div>
              <div className="text-xs text-muted-foreground">
                {t('att.hours')}
              </div>
              <span className="tabular-nums text-foreground">
                {fmtHours(hoursOf(r))}
              </span>
            </div>
          </div>
        </div>
      )
    },
    {
      key: 'employee',
      header: t('review.employee'),
      phone: 'hide',
      cell: (r) => who(r)
    },
    { key: 'in', header: t('my.checkIn'), phone: 'hide', cell: inCell },
    { key: 'out', header: t('my.checkOut'), phone: 'hide', cell: outCell },
    {
      key: 'hours',
      header: t('att.hours'),
      phone: 'hide',
      className: 'whitespace-nowrap tabular-nums',
      cell: (r) =>
        days[r.loginId] === undefined ? (
          <Skeleton className="h-4 w-10" />
        ) : (
          fmtHours(hoursOf(r))
        )
    },
    {
      key: 'status',
      header: t('my.status'),
      phone: 'hide',
      cell: (r) => <TeamBadge k={kindOf(r)} />
    }
  ];

  const numCell = (n: number, extra?: string, tone = 'text-warning-text') =>
    n ? (
      <span className={`whitespace-nowrap font-medium tabular-nums ${tone}`}>
        {n}
        {extra && (
          <span className="font-normal text-muted-foreground"> · {extra}</span>
        )}
      </span>
    ) : (
      <span className="tabular-nums text-muted-foreground">0</span>
    );
  const issues = (r: Row) => r.lateN + r.earlyN + r.missIn + r.missOut;
  const issueBadge = (r: Row) =>
    is.clean(r) ? (
      <Badge tone="success" icon={<KindIcon kind="onTime" size={13} />} nowrap>
        {t('team.clean')}
      </Badge>
    ) : (
      <Badge
        tone={r.missIn + r.missOut ? 'danger' : 'warning'}
        icon={
          <KindIcon
            kind={r.missIn + r.missOut ? 'missOut' : 'late'}
            size={13}
          />
        }
        nowrap
      >
        {issues(r) === 1
          ? t('team.issueOne')
          : t('team.issueCount', { n: issues(r) })}
      </Badge>
    );

  const rangeColumns: Column<Row>[] = [
    {
      key: 'employee',
      header: t('review.employee'),
      phone: 'title',
      cell: (r) => who(r)
    },
    {
      key: 'penalty',
      header: t('team.issues'),
      phone: 'aside',
      cell: issueBadge
    },
    {
      key: 'late',
      header: t('team.late'),
      cell: (r) => numCell(r.lateN, r.lateN ? fmtDur(r.lateSec) : '')
    },
    {
      key: 'early',
      header: t('team.early'),
      cell: (r) => numCell(r.earlyN, r.earlyN ? fmtDur(r.earlySec) : '')
    },
    {
      key: 'missIn',
      header: t('team.missIn'),
      cell: (r) => numCell(r.missIn, '', 'text-danger-text')
    },
    {
      key: 'missOut',
      header: t('team.missOut'),
      cell: (r) => numCell(r.missOut, '', 'text-danger-text')
    }
  ];

  const open = (r: Row) =>
    router.push(
      `/admin/attms/${encodeURIComponent(r.loginId)}?from=${from}&to=${to}`
    );

  const exportExcel = () => {
    if (single)
      return downloadExcel(
        shown.map((r) => {
          const d = days[r.loginId];
          const k = kindOf(r);
          return {
            [t('review.employee')]: r.name,
            [t('team.id')]: r.internalId || r.loginId,
            [t('review.department')]: r.department,
            [t('team.d.date')]: from,
            [t('team.d.checkIn')]: d?.checkIn ? fmtTime(d.checkIn) : '',
            [t('team.d.checkOut')]: d?.checkOut ? fmtTime(d.checkOut) : '',
            [t('att.hours')]: d
              ? fmtHours(workedMinutes(d, today, appNow()))
              : '',
            [t('team.d.lateTime')]:
              d?.lateIn === 1
                ? `${durationMinutes(d.lateTime)} ${t('team.minutes')}`
                : '',
            [t('team.d.earlyOutTime')]:
              d?.earlyOut === 1
                ? `${durationMinutes(d.earlyOutTime)} ${t('team.minutes')}`
                : '',
            [t('my.status')]: k === 'loading' ? '' : t(`att.team.k.${k}`),
            [t('team.d.remark')]: d?.reason || d?.expDay || d?.holiday || ''
          };
        }),
        `attendance_${from}.xlsx`
      );
    return downloadExcel(
      shown.map((r) => ({
        [t('review.employee')]: r.name,
        [t('team.id')]: r.internalId || r.loginId,
        [t('review.department')]: r.department,
        [t('team.late')]: r.lateN,
        [t('team.lateTime')]: r.lateN ? fmtDur(r.lateSec) : '',
        [t('team.early')]: r.earlyN,
        [t('team.earlyTime')]: r.earlyN ? fmtDur(r.earlySec) : '',
        // the minute buckets the old table offered as extra columns
        ...Object.fromEntries(
          BUCKETS.flatMap((b) => {
            const label = b.replace('_', '–').replace('Over–60', '60+');
            return [
              [
                `${t('team.late')} ${label} ${t('team.minutes')}`,
                Number(r.raw[`totLateIn${b}`]) || 0
              ],
              [
                `${t('team.early')} ${label} ${t('team.minutes')}`,
                Number(r.raw[`totEarlyOut${b}`]) || 0
              ]
            ];
          })
        ),
        [t('team.missIn')]: r.missIn,
        [t('team.missOut')]: r.missOut
      })),
      `attendance_${from}_${to}.xlsx`
    );
  };

  const tabIcon = (k: DayKind, tone?: Tone) => (
    <span
      className={cn(
        'flex h-4 w-4 items-center justify-center rounded-full',
        TONE_CLASSES[tone ?? 'neutral']
      )}
    >
      <KindIcon kind={k} size={10} />
    </span>
  );
  const busyCounts = loading || !!error;
  const dayOptions = [
    { key: 'all' as DayFilter, label: t('team.f.all'), count: dayCount('all') },
    {
      key: 'in' as DayFilter,
      label: t('att.team.f.in'),
      count: dayCount('in'),
      icon: tabIcon('working', 'success')
    },
    {
      key: 'late' as DayFilter,
      label: t('att.team.f.late'),
      count: dayCount('late'),
      icon: tabIcon('late', 'warning')
    },
    {
      key: 'absent' as DayFilter,
      label: t('att.team.f.absent'),
      count: dayCount('absent'),
      icon: tabIcon('absent', 'danger')
    },
    {
      key: 'leave' as DayFilter,
      label: t('att.team.f.leave'),
      count: dayCount('leave'),
      icon: tabIcon('leave', 'info')
    },
    // "not checked in yet" only means something while the day is running
    ...(isToday || dayFilter === 'notIn'
      ? [
          {
            key: 'notIn' as DayFilter,
            label: t('att.team.f.notIn'),
            count: dayCount('notIn'),
            icon: tabIcon('notIn')
          }
        ]
      : [])
  ].map((o) =>
    busyCounts || (pending && o.key !== 'all') ? { ...o, count: undefined } : o
  );
  const rangeOptions = (
    [
      ['all', undefined, undefined],
      ['late', 'late', 'warning'],
      ['early', 'early', 'warning'],
      ['missed', 'missOut', 'danger'],
      ['clean', 'onTime', 'success']
    ] as [RangeFilter, DayKind | undefined, Tone | undefined][]
  ).map(([k, icon, tone]) => ({
    key: k,
    label: t(`team.f.${k}`),
    count: busyCounts ? undefined : rangeCount(k),
    icon: icon ? tabIcon(icon, tone) : undefined
  }));

  // the department select: the org units of the people in scope (a manager: their own units)
  // (a unit stays when it, or one of its teams, has people in scope)
  const units = scopeUnits.current;
  const deptOptions = depts.filter((d, i) => {
    if (!units || d.code === dept || units.has(d.name)) return true;
    for (let j = i + 1; j < depts.length && depts[j].depth > d.depth; j++)
      if (units.has(depts[j].name)) return true;
    return false;
  });
  const deptSelect =
    deptOptions.length > 1 || dept ? (
      <NativeSelect
        aria-label={t('review.department')}
        value={dept}
        onChange={(e) => setDept(e.target.value)}
        wrapperClassName="min-w-0 sm:w-52"
      >
        <option value="">{t('review.allDepartments')}</option>
        {deptOptions.map((d) => (
          <option key={d.code} value={d.code}>
            {`${'\u00a0\u00a0'.repeat(d.depth)}${d.name}`}
          </option>
        ))}
      </NativeSelect>
    ) : null;
  const PERIODS: Period[] = [
    'today',
    'yesterday',
    'thisWeek',
    'thisMonth',
    'lastMonth',
    'thisYear',
    'custom'
  ];
  const periodSelect = (
    <NativeSelect
      aria-label={t('review.period')}
      value={period}
      onChange={(e) => choosePeriod(e.target.value as Period)}
      wrapperClassName="min-w-0 sm:w-44"
    >
      {PERIODS.map((p) => (
        <option key={p} value={p}>
          {p === 'yesterday' ? t('att.team.yesterday') : t(`team.p.${p}`)}
        </option>
      ))}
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
            onChange={(e) => e.target.value && setTo(e.target.value)}
          />
        </FormField>
      </div>
    ) : null;
  const activeFilters = (dept ? 1 : 0) + (period !== 'today' ? 1 : 0);

  // a filter that finds nobody: say the good news in words
  const emptyText = (() => {
    if (query.trim()) return t('team.none');
    if (single) {
      if (dayFilter === 'late') return t('att.team.noLate');
      if (dayFilter === 'absent') return t('att.team.noAbsent');
      if (dayFilter === 'leave') return t('att.team.noLeave');
      if (dayFilter === 'notIn') return t('att.team.allIn');
      if (dayFilter === 'in') return t('att.team.noneIn');
    } else {
      if (rangeFilter === 'late') return t('att.team.noLatePeriod');
      if (rangeFilter === 'early') return t('att.team.noEarlyPeriod');
      if (rangeFilter === 'missed') return t('att.team.noMissedPeriod');
    }
    return t('team.none');
  })();

  const refreshButton = (
    <IconButton
      label={t('att.team.refresh')}
      icon={
        <Refresh2
          size={18}
          color="currentColor"
          className={
            loading || pending ? 'animate-spin motion-reduce:animate-none' : ''
          }
        />
      }
      onClick={() => setReload((n) => n + 1)}
      disabled={loading}
    />
  );

  return (
    <PageShell width="full">
      <PageHeader
        icon={<Note size={22} color="currentColor" variant="Bold" />}
        title={t('nav.attms')}
        subtitle={single ? t('att.team.subtitleDay') : t('team.subtitle')}
        actions={
          <>
            <MachineSyncButton onSynced={() => setReload((n) => n + 1)} />
            {phone === false && (
              <ExportButton
                onClick={exportExcel}
                disabled={!shown.length || pending}
              />
            )}
          </>
        }
      />

      <section aria-label={t('req.filters')} className="space-y-3">
        {/* the date being shown, and when it was read */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-foreground">
            {isToday
              ? t('att.team.todayIs', { date: fmtRange(from, to, lang) })
              : fmtRange(from, to, lang)}
          </h2>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            {updatedAt && !loading && (
              <span aria-live="polite">
                {pending
                  ? t('att.team.loadingDays', {
                      n: searched.filter((r) => kindOf(r) !== 'loading').length,
                      total: searched.length
                    })
                  : t('att.team.updated', {
                      time: `${String(updatedAt.getHours()).padStart(
                        2,
                        '0'
                      )}:${String(updatedAt.getMinutes()).padStart(2, '0')}`
                    })}
              </span>
            )}
            {refreshButton}
          </div>
        </div>

        {/* 1. the main filter: today's strip (or the period's) */}
        {single ? (
          <StatusTabs
            label={t('team.show')}
            options={dayOptions}
            value={dayFilter}
            onChange={setDayFilter}
          />
        ) : (
          <StatusTabs
            label={t('team.show')}
            options={rangeOptions}
            value={rangeFilter}
            onChange={setRangeFilter}
          />
        )}

        {/* 2. quiet filters: computers inline */}
        <div className="hidden flex-wrap items-end gap-2 md:flex">
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder={t('review.search')}
            className="min-w-[220px] max-w-sm flex-1"
          />
          {deptSelect}
          {periodSelect}
          {customDates}
        </div>
        {/* phones: search + a Filters sheet */}
        <div className="space-y-2 md:hidden">
          <div className="flex items-center gap-2">
            <SearchBox
              value={query}
              onChange={setQuery}
              placeholder={t('review.search')}
              className="min-w-0 flex-1"
            />
            <FilterSheet active={activeFilters}>
              {deptSelect && (
                <FilterGroup label={t('review.department')}>
                  <div className="[&>div]:w-full">{deptSelect}</div>
                </FilterGroup>
              )}
              <FilterGroup label={t('review.period')}>
                <div className="[&>div]:w-full">{periodSelect}</div>
              </FilterGroup>
              {customDates}
            </FilterSheet>
          </div>
        </div>
      </section>

      <ResponsiveList
        rows={shown}
        columns={single ? dayColumns : rangeColumns}
        rowKey={(r) => r.loginId}
        loading={loading}
        error={error}
        onRetry={() => setReload((n) => n + 1)}
        empty={emptyText}
        emptyIcon={
          !query.trim() &&
          (single
            ? dayFilter !== 'all' && dayFilter !== 'in'
            : rangeFilter !== 'all' && rangeFilter !== 'clean') ? (
            <span className="text-success-text">
              <KindIcon kind="onTime" size={32} />
            </span>
          ) : undefined
        }
        onOpen={open}
        openLabel={t('team.openDays')}
        onRowKey={phone === false ? () => {} : undefined}
        pageSize={30}
      />
    </PageShell>
  );
}
