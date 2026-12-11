'use client';
/**
 * My overtime: the employee's own overtime requests for a year, as cards on phones and a table on
 * larger screens. Request new overtime or open one to see its approval line.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Add, Timer1 } from 'iconsax-react';
import toast from 'react-hot-toast';
import PageHeader from '@/components/management/PageHeader';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import {
  FilterChips,
  PeriodStepper,
  RequestStatus
} from '@/components/lists/ListControls';
import AddOverTime from '@/components/overTime/addOverTime';
import OverTimeDetail from '@/components/overTime/overTimeDetail';
import { myOverTime } from '@/backend/overTime';
import { errorMessage } from '@/backend/management';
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
type Filter = 'ALL' | 'REQUEST' | 'PENDING' | 'ACCEPTED' | 'REJECTED';

export default function MyOvertimePage() {
  const { t, lang } = useI18n();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [rows, setRows] = useState<OtRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [reload, setReload] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r: any = await myOverTime({
        startDate: `${year}-01-01`,
        endDate: `${year}-12-31`,
        pageable: { page: 0, size: 500, sort: ['id'] }
      });
      const p = r?.data?.payload ?? {};
      setRows(p.data ?? []);
      setCounts({
        ALL: (p.data ?? []).length, // the backend total leaves some statuses out
        REQUEST: p.request_count ?? 0,
        PENDING: p.pending_count ?? 0,
        ACCEPTED: p.accepted_count ?? 0,
        REJECTED: p.rejected_count ?? 0
      });
    } catch (e) {
      setRows([]);
      toast.error(t('list.loadFailed', { msg: errorMessage(e) }));
    } finally {
      setLoading(false);
    }
  }, [year, t]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (reload) {
      setReload(false);
      load();
    }
  }, [reload, load]);

  const shown = useMemo(
    () =>
      (filter === 'ALL' ? rows : rows.filter((r) => r.status === filter))
        .slice()
        .sort((a, b) =>
          (b.overtimeDate || '').localeCompare(a.overtimeDate || '')
        ),
    [rows, filter]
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
    ['ALL', 'REQUEST', 'PENDING', 'ACCEPTED', 'REJECTED'] as Filter[]
  ).map((k) => ({
    key: k,
    label: k === 'ALL' ? t('list.all') : t(`list.status.${k}`),
    count: counts[k]
  }));

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      <PageHeader
        icon={<Timer1 size={22} color="#596AF4" variant="Bold" />}
        title={t('nav.overtime')}
        subtitle={t('my.otSubtitle')}
        actions={
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Add size={18} color="currentColor" />
            {t('rf.requestOvertime')}
          </button>
        }
      />

      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <FilterChips
          label={t('my.status')}
          options={statusOptions}
          value={filter}
          onChange={setFilter}
        />
        <PeriodStepper
          label={String(year)}
          onPrev={() => setYear((y) => y - 1)}
          onNext={() => setYear((y) => y + 1)}
          nextDisabled={year >= thisYear + 1}
        />
      </div>

      <ResponsiveList
        rows={shown}
        columns={columns}
        rowKey={(r) => r.id}
        loading={loading}
        empty={
          filter === 'ALL' ? t('my.noOt', { year }) : t('list.noneWithStatus')
        }
        onOpen={(r) => setOpenId(r.id)}
      />

      {adding && (
        <AddOverTime
          isOpen={adding}
          setIsOpen={setAdding}
          setIsReload={setReload}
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
