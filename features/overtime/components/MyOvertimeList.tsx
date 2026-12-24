'use client';
/**
 * My overtime: the employee's own overtime requests for a period, as cards on phones and a table on
 * larger screens. Request new overtime or open one to see its approval line.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Add, Timer1 } from 'iconsax-react';
import toast from 'react-hot-toast';
import PageHeader from '@/components/management/PageHeader';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { FilterChips, RequestStatus } from '@/components/lists/ListControls';
import {
  matches,
  Period,
  PeriodSelect,
  periodRange,
  SearchBox
} from '@/components/lists/RequestFilters';
import AddOverTime, {
  OvertimePrefill
} from '@/features/overtime/components/addOverTime';
import { confirmAction } from '@/components/ui/confirm';
import OverTimeDetail from '@/features/overtime/components/overTimeDetail';
import { cancelMyOvertime, myOverTime } from '@/features/overtime/api/overTime';
import { errorMessage } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { fmtDay, fmtTime, fmtWeekday } from '@/lib/listFormat';

type OtRow = {
  id: number;
  overtimeDate: string;
  requestDate?: string;
  startTime?: string;
  endTime?: string;
  duration?: string;
  overTimeType?: 'WEEK_DAY' | 'WEEKEND' | 'HOLIDAY';
  reason?: string;
  status: string;
  approver?: { loginId?: string; name?: string; fullName?: string }[];
};
type Filter =
  | 'ALL'
  | 'REQUEST'
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELLED';
/** the employee can still withdraw these */
const OPEN = new Set(['REQUEST', 'PENDING']);
/** these can be sent again */
const CLOSED = new Set(['CANCELLED', 'REJECTED']);

export default function MyOvertimeList({
  title,
  above
}: {
  /** Page heading; defaults to Overtime. */
  title?: string;
  /** Shown under the heading (the Leave | Overtime switch on /requests). */
  above?: React.ReactNode;
} = {}) {
  const { t, lang } = useI18n();
  const [period, setPeriod] = useState<Period>('thisYear');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<OtRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [adding, setAdding] = useState(false);
  const [prefill, setPrefill] = useState<OvertimePrefill | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [reload, setReload] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [startDate, endDate] = periodRange(period);
      const r: any = await myOverTime({
        startDate,
        endDate,
        pageable: { page: 0, size: 500, sort: ['id'] }
      });
      if (r instanceof Error || !r?.data) throw r;
      const p = r.data.payload ?? {};
      setRows(p.data ?? []);
    } catch (e) {
      setRows([]);
      setError(t('list.loadFailed', { msg: errorMessage(e) }));
    } finally {
      setLoading(false);
    }
  }, [period, t]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (reload) {
      setReload(false);
      load();
    }
  }, [reload, load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: rows.length };
    rows.forEach((r) => (c[r.status] = (c[r.status] ?? 0) + 1));
    return c;
  }, [rows]);

  const cancel = async (r: OtRow) => {
    if (!(await confirmAction(t('leaveAct.otCancelConfirm'), { danger: true })))
      return;
    try {
      await cancelMyOvertime(r.id);
      toast.success(t('leaveAct.otCancelled'));
      load();
    } catch (e) {
      toast.error(t('leaveAct.failed', { msg: errorMessage(e) }));
    }
  };

  const sendAgain = (r: OtRow) => {
    setPrefill({
      overtimeDate: r.overtimeDate,
      startTime: r.startTime,
      endTime: r.endTime,
      reason: r.reason
    });
    setAdding(true);
  };

  const shown = useMemo(
    () =>
      (filter === 'ALL' ? rows : rows.filter((r) => r.status === filter))
        .filter((r) =>
          matches(
            query,
            r.reason,
            fmtDay(r.overtimeDate, lang),
            r.overTimeType && t(`my.otType.${r.overTimeType}`),
            t(`list.status.${r.status}`)
          )
        )
        .slice()
        .sort((a, b) =>
          (b.overtimeDate || '').localeCompare(a.overtimeDate || '')
        ),
    [rows, filter, query, lang, t]
  );

  const columns: Column<OtRow>[] = [
    {
      key: 'date',
      header: t('my.date'),
      phone: 'title',
      cell: (r) => (
        <span className="font-medium text-gray-900 dark:text-white">
          {fmtWeekday(r.overtimeDate, lang)} {fmtDay(r.overtimeDate, lang)}
        </span>
      )
    },
    {
      key: 'time',
      header: t('my.time'),
      className: 'whitespace-nowrap',
      cell: (r) => `${fmtTime(r.startTime)} – ${fmtTime(r.endTime)}`
    },
    {
      key: 'duration',
      header: t('my.duration'),
      cell: (r) => r.duration || '—'
    },
    {
      key: 'type',
      header: t('my.type'),
      cell: (r) => (r.overTimeType ? t(`my.otType.${r.overTimeType}`) : '—')
    },
    {
      key: 'reason',
      header: t('my.reason'),
      className: 'max-w-[260px] truncate text-gray-600',
      cell: (r) => r.reason || '—'
    },
    {
      key: 'status',
      header: t('my.status'),
      phone: 'aside',
      cell: (r) => <RequestStatus status={r.status} />
    }
  ];

  const statusOptions = (
    [
      'ALL',
      'REQUEST',
      'PENDING',
      'ACCEPTED',
      'REJECTED',
      'CANCELLED'
    ] as Filter[]
  )
    .filter((k) => k !== 'CANCELLED' || counts.CANCELLED)
    .map((k) => ({
      key: k,
      label: k === 'ALL' ? t('list.all') : t(`list.status.${k}`),
      count: counts[k]
    }));

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      <PageHeader
        icon={<Timer1 size={22} color="#596AF4" variant="Bold" />}
        title={title ?? t('nav.overtime')}
        subtitle={t('my.otSubtitle')}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setPrefill(null);
                setAdding(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <Add size={18} color="currentColor" />
              {t('rf.requestOvertime')}
            </button>
          </>
        }
      />
      {above}

      {/* same filters as Approvals: search and period, then status */}
      <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <SearchBox
          value={query}
          onChange={setQuery}
          placeholder={t('my.search')}
        />
        <PeriodSelect value={period} onChange={setPeriod} pastYears={5} />
      </div>

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <FilterChips
          label={t('my.status')}
          options={statusOptions}
          value={filter}
          onChange={setFilter}
        />
      </div>

      <ResponsiveList
        rows={shown}
        columns={columns}
        rowKey={(r) => r.id}
        loading={loading}
        error={error}
        onRetry={load}
        empty={
          filter === 'ALL' && !query.trim()
            ? t('my.noneInPeriod')
            : t('list.noneWithStatus')
        }
        onOpen={(r) => setOpenId(r.id)}
        actions={[
          {
            label: t('leaveAct.cancel'),
            danger: true,
            show: (r) => OPEN.has(r.status),
            onPress: cancel
          },
          {
            label: t('leaveAct.sendAgain'),
            show: (r) => CLOSED.has(r.status),
            onPress: sendAgain
          }
        ]}
      />

      {adding && (
        <AddOverTime
          isOpen={adding}
          setIsOpen={setAdding}
          setIsReload={setReload}
          prefill={prefill}
        />
      )}
      {openId !== null && (
        <OverTimeDetail
          isOpen={openId !== null}
          setIsOpen={(v: boolean) => !v && setOpenId(null)}
          param={openId}
          refreshData={load}
          type="overtime"
        />
      )}
    </div>
  );
}
