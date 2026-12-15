'use client';
/**
 * HR / managers: everyone's attendance for a period — late arrivals, early leaves, missed punches.
 * Opening a person goes to their day-by-day page (/admin/attms/{loginId}?from&to), whose back link
 * returns here with the same dates. Cards on phones, a table from md (components/lists).
 */
import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { DocumentDownload, Note, SearchNormal1 } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { FilterChips } from '@/components/lists/ListControls';
import { getNewAttendancesOrganization } from '@/features/attendance/api/attendances';
import { findAllDepartment } from '@/features/org/api/department';
import { downloadExcel } from '@/lib/api/excel';
import { errorMessage } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { usePhone } from '@/lib/device';
import MachineSyncButton from '@/features/attendance/components/MachineSyncButton';
import { fmtRange, isoDay } from '@/lib/listFormat';

type Raw = Record<string, any>;
type Row = {
  loginId: string;
  name: string;
  internalId: string;
  department: string;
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
  | 'thisWeek'
  | 'thisMonth'
  | 'lastMonth'
  | 'thisYear'
  | 'custom';
type Filter = 'all' | 'late' | 'early' | 'missed' | 'clean';

const BUCKETS = ['1_5', '5_15', '15_60', 'Over_60'];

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

function rangeOf(p: Period): [string, string] {
  const now = new Date();
  const y = now.getFullYear(),
    m = now.getMonth(),
    d = now.getDate();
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

export default function TeamAttendance() {
  const { t, lang } = useI18n();
  const phone = usePhone(); // Excel export is a computer task
  const router = useRouter();
  const params = useSearchParams();
  const urlFrom = params.get('from'),
    urlTo = params.get('to');
  const back = !!(urlFrom && urlTo);

  const [period, setPeriod] = useState<Period>(back ? 'custom' : 'today');
  const [from, setFrom] = useState(urlFrom || rangeOf('today')[0]);
  const [to, setTo] = useState(urlTo || rangeOf('today')[1]);
  const [dept, setDept] = useState('');
  const [depts, setDepts] = useState<{ code: string; name: string }[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  // bumped after a machine sync, to load the new punches
  const [reload, setReload] = useState(0);

  useEffect(() => {
    findAllDepartment()
      .then((r: any) =>
        setDepts(
          (r?.data?.payload ?? [])
            .filter((d: any) => d?.departmentCode)
            .map((d: any) => ({
              code: d.departmentCode,
              name: d.name || d.departmentCode
            }))
            .sort((a: any, b: any) => a.name.localeCompare(b.name))
        )
      )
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

  useEffect(() => {
    if (!from || !to || from > to) return;
    let live = true;
    setLoading(true);
    const timer = setTimeout(() => {
      getNewAttendancesOrganization({
        startDate: from,
        endDate: to,
        dvsn_CD: dept
      })
        .then((r: any) => live && setRows((r?.data?.payload ?? []).map(toRow)))
        .catch((e) => {
          if (!live) return;
          setRows([]);
          toast.error(t('list.loadFailed', { msg: errorMessage(e) }));
        })
        .finally(() => live && setLoading(false));
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [from, to, dept, t, reload]);

  const is = {
    late: (r: Row) => r.lateN > 0,
    early: (r: Row) => r.earlyN > 0,
    missed: (r: Row) => r.missIn + r.missOut > 0,
    clean: (r: Row) => !r.lateN && !r.earlyN && !r.missIn && !r.missOut
  };

  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? rows.filter((r) =>
          [r.name, r.loginId, r.internalId].some((v) =>
            v.toLowerCase().includes(q)
          )
        )
      : rows;
  }, [rows, query]);

  const shown = useMemo(
    () =>
      (filter === 'all' ? searched : searched.filter(is[filter]))
        .slice()
        .sort(
          (a, b) =>
            b.penalty - a.penalty ||
            b.lateN - a.lateN ||
            a.name.localeCompare(b.name)
        ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [searched, filter]
  );

  const count = (f: Filter) =>
    f === 'all' ? searched.length : searched.filter(is[f]).length;
  const totals = {
    late: searched.reduce((s, r) => s + r.lateN, 0),
    early: searched.reduce((s, r) => s + r.earlyN, 0),
    missed: searched.reduce((s, r) => s + r.missIn + r.missOut, 0)
  };

  const numCell = (n: number, extra?: string, tone = 'text-amber-700') =>
    n ? (
      <span className={`whitespace-nowrap font-medium ${tone}`}>
        {n}
        {extra && <span className="font-normal text-gray-500"> · {extra}</span>}
      </span>
    ) : (
      <span className="text-gray-300 dark:text-gray-600">0</span>
    );

  const columns: Column<Row>[] = [
    {
      key: 'employee',
      header: t('review.employee'),
      phone: 'title',
      cell: (r) => (
        <div className="min-w-0">
          <div className="font-medium text-gray-900 dark:text-white">
            {r.name}
          </div>
          <div className="truncate text-xs font-normal text-gray-500">
            {[r.department, r.internalId].filter(Boolean).join(' · ') ||
              r.loginId}
          </div>
        </div>
      )
    },
    {
      key: 'penalty',
      header: t('team.issues'),
      phone: 'aside',
      cell: (r) =>
        is.clean(r) ? (
          <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-500/10 dark:text-green-400">
            {t('team.clean')}
          </span>
        ) : (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
            {t('team.issueCount', {
              n: r.lateN + r.earlyN + r.missIn + r.missOut
            })}
          </span>
        )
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
      cell: (r) => numCell(r.missIn, '', 'text-red-600')
    },
    {
      key: 'missOut',
      header: t('team.missOut'),
      cell: (r) => numCell(r.missOut, '', 'text-red-600')
    }
  ];

  const open = (r: Row) =>
    router.push(
      `/admin/attms/${encodeURIComponent(r.loginId)}?from=${from}&to=${to}`
    );

  const exportExcel = () =>
    downloadExcel(
      shown.map((r) => ({
        [t('review.employee')]: r.name,
        ID: r.internalId || r.loginId,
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
                `${t('team.late')} ${label} min`,
                Number(r.raw[`totLateIn${b}`]) || 0
              ],
              [
                `${t('team.early')} ${label} min`,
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

  const ctl =
    'h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200';
  const filters: { key: Filter; label: string; count: number }[] = (
    ['all', 'late', 'early', 'missed', 'clean'] as Filter[]
  ).map((k) => ({ key: k, label: t(`team.f.${k}`), count: count(k) }));

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      <PageHeader
        icon={<Note size={22} color="#596AF4" variant="Bold" />}
        title={t('nav.attms')}
        subtitle={t('team.subtitle')}
        actions={
          <>
            <MachineSyncButton onSynced={() => setReload((n) => n + 1)} />
            {phone === false && (
              <button
                type="button"
                onClick={exportExcel}
                disabled={!shown.length}
                className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
              >
                <DocumentDownload size={18} color="currentColor" />
                {t('review.export')}
              </button>
            )}
          </>
        }
      />

      <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <label className="relative block">
          <span className="sr-only">{t('review.search')}</span>
          <SearchNormal1
            size={16}
            color="#9CA3AF"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
          />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('review.search')}
            className={`${ctl} w-full pl-9`}
          />
        </label>
        <select
          aria-label={t('review.department')}
          value={dept}
          onChange={(e) => setDept(e.target.value)}
          className={ctl}
        >
          <option value="">{t('review.allDepartments')}</option>
          {depts.map((d) => (
            <option key={d.code} value={d.code}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          aria-label={t('review.period')}
          value={period}
          onChange={(e) => choosePeriod(e.target.value as Period)}
          className={ctl}
        >
          {(
            [
              'today',
              'thisWeek',
              'thisMonth',
              'lastMonth',
              'thisYear',
              'custom'
            ] as Period[]
          ).map((p) => (
            <option key={p} value={p}>
              {t(`team.p.${p}`)}
            </option>
          ))}
        </select>
      </div>

      {period === 'custom' && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            <span className="text-gray-500">{t('team.from')}</span>
            <input
              type="date"
              value={from}
              max={to}
              onChange={(e) => e.target.value && setFrom(e.target.value)}
              className={ctl}
            />
          </label>
          <label className="flex items-center gap-2">
            <span className="text-gray-500">{t('team.to')}</span>
            <input
              type="date"
              value={to}
              min={from}
              onChange={(e) => e.target.value && setTo(e.target.value)}
              className={ctl}
            />
          </label>
        </div>
      )}

      {/* period summary */}
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          [t('team.people'), searched.length, 'text-gray-900 dark:text-white'],
          [t('team.late'), totals.late, 'text-amber-600'],
          [t('team.early'), totals.early, 'text-amber-600'],
          [t('team.missedPunches'), totals.missed, 'text-red-600']
        ].map(([label, n, tone]) => (
          <div
            key={String(label)}
            className="rounded-xl border border-gray-100 bg-white px-3 py-2.5 dark:border-gray-800 dark:bg-gray-900"
          >
            <div className="text-xs text-gray-500">{label}</div>
            <div className={`text-xl font-semibold ${tone}`}>
              {loading ? '–' : n}
            </div>
          </div>
        ))}
      </div>

      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <FilterChips
          label={t('team.show')}
          options={filters}
          value={filter}
          onChange={setFilter}
        />
        <span className="text-sm text-gray-500">
          {fmtRange(from, to, lang)}
        </span>
      </div>

      <ResponsiveList
        rows={shown}
        columns={columns}
        rowKey={(r) => r.loginId}
        loading={loading}
        empty={t('team.none')}
        onOpen={open}
        openLabel={t('team.openDays')}
        pageSize={30}
      />
    </div>
  );
}
