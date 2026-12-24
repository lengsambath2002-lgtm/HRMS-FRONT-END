'use client';
/**
 * My leave: the employee's own leave requests for a period, as cards on phones and a table on larger
 * screens. Request a new one, open one to see its approval line, cancel one before the final approval, or send a cancelled / rejected one again.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DocumentText } from 'iconsax-react';
import toast from 'react-hot-toast';
import { Add } from 'iconsax-react';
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
import AddLeave, { LeavePrefill } from '@/features/leave/components/addLeave';
import LeaveDetail from '@/features/leave/components/leaveDetail';
import {
  cancelMyLeave,
  leavesTypes as getLeaveTypes,
  myLeave
} from '@/features/leave/api/leave';
import { errorMessage } from '@/features/employees/api/management';
import { confirmAction } from '@/components/ui/confirm';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { fmtDay, fmtRange } from '@/lib/listFormat';

type Person = { loginId?: string; name?: string; fullName?: string };
type LeaveRow = {
  id: number;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  startShift?: string;
  endShift?: string;
  startShiftName?: string;
  endShiftName?: string;
  workDayFraction?: number;
  reason?: string;
  status: string;
  appliedDate?: string;
  approver?: Person[];
  managerApproved?: { loginId: string }[];
  managerRejected?: { loginId: string }[];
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

export default function MyLeaveList({
  title,
  above
}: {
  /** Page heading; defaults to Leave. */
  title?: string;
  /** Shown under the heading (the Leave | Overtime switch on /requests). */
  above?: React.ReactNode;
} = {}) {
  const { t, lang } = useI18n();
  const [period, setPeriod] = useState<Period>('thisYear');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<LeaveRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [types, setTypes] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [prefill, setPrefill] = useState<LeavePrefill | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [reload, setReload] = useState(false);

  useEffect(() => {
    getLeaveTypes()
      .then((r: any) => {
        const map: Record<string, string> = {};
        (r?.data?.payload ?? []).forEach((x: any) => (map[x.id] = x.name));
        setTypes(map);
      })
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [startDate, endDate] = periodRange(period);
      const r: any = await myLeave({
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

  const sendAgain = (r: LeaveRow) => {
    setPrefill({
      leaveTypeId: r.leaveTypeId,
      startDate: r.startDate,
      endDate: r.endDate,
      startShift: r.startShift,
      endShift: r.endShift,
      reason: r.reason
    });
    setAdding(true);
  };

  const typeName = (id: string) =>
    types[id] ??
    id
      ?.replace(/_/g, ' ')
      .toLowerCase()
      .replace(/^\w/, (c) => c.toUpperCase());

  const shown = useMemo(
    () =>
      (filter === 'ALL' ? rows : rows.filter((r) => r.status === filter))
        .filter((r) =>
          matches(
            query,
            typeName(r.leaveTypeId),
            r.reason,
            fmtRange(r.startDate, r.endDate, lang),
            t(`list.status.${r.status}`)
          )
        )
        .slice()
        .sort((a, b) => (b.startDate || '').localeCompare(a.startDate || '')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, filter, query, types, lang]
  );

  const cancel = async (r: LeaveRow) => {
    if (!(await confirmAction(t('leaveAct.cancelConfirm'), { danger: true })))
      return;
    try {
      await cancelMyLeave(r.id);
      toast.success(t('leaveAct.cancelled'));
      load();
    } catch (e) {
      toast.error(t('leaveAct.failed', { msg: errorMessage(e) }));
    }
  };

  const columns: Column<LeaveRow>[] = [
    {
      key: 'dates',
      header: t('my.dates'),
      phone: 'title',
      cell: (r) => (
        <div>
          <div className="font-medium text-gray-900 dark:text-white">
            {fmtRange(r.startDate, r.endDate, lang)}
          </div>
          <div className="text-xs font-normal text-gray-500 md:hidden">
            {typeName(r.leaveTypeId)}
          </div>
        </div>
      )
    },
    {
      key: 'type',
      header: t('my.type'),
      phone: 'hide',
      cell: (r) => typeName(r.leaveTypeId)
    },
    {
      key: 'days',
      header: t('my.days'),
      cell: (r) => (r.workDayFraction ?? '—').toString()
    },
    {
      key: 'approvers',
      header: t('my.approvers'),
      cell: (r) => <Approvers row={r} />
    },
    {
      key: 'status',
      header: t('my.status'),
      phone: 'aside',
      cell: (r) => <RequestStatus status={r.status} />
    },
    {
      key: 'applied',
      header: t('my.applied'),
      className: 'whitespace-nowrap text-gray-500',
      cell: (r) => fmtDay(r.appliedDate, lang)
    }
  ];

  const statusOptions: { key: Filter; label: string; count?: number }[] = (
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
        icon={<DocumentText size={22} color="#596AF4" variant="Bold" />}
        title={title ?? t('nav.leave')}
        subtitle={t('my.leaveSubtitle')}
        actions={
          <button
            type="button"
            onClick={() => {
              setPrefill(null);
              setAdding(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Add size={18} color="currentColor" />
            {t('rf.requestLeave')}
          </button>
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
        <AddLeave
          isOpen={adding}
          setIsOpen={setAdding}
          setIsReload={setReload}
          prefill={prefill}
        />
      )}
      {openId !== null && (
        <LeaveDetail
          isOpen={openId !== null}
          setIsOpen={(v: boolean) => !v && setOpenId(null)}
          param={openId}
          mode="view"
          setIsReload={setReload}
          refreshData={load}
          type="leave"
        />
      )}
    </div>
  );
}

/** Approvers in order, with a mark for who approved or rejected. */
function Approvers({ row }: { row: LeaveRow }) {
  const ok = new Set((row.managerApproved ?? []).map((m) => m.loginId));
  const no = new Set((row.managerRejected ?? []).map((m) => m.loginId));
  const list = row.approver ?? [];
  if (!list.length) return <span className="text-gray-400">—</span>;
  return (
    <span className="flex flex-wrap gap-x-2 gap-y-0.5">
      {list.map((p) => {
        const id = p.loginId ?? '';
        const mark = ok.has(id) ? '✓' : no.has(id) ? '✕' : '';
        const color = ok.has(id)
          ? 'text-green-600'
          : no.has(id)
          ? 'text-red-600'
          : 'text-gray-400';
        return (
          <span
            key={id}
            className={`whitespace-nowrap ${mark ? '' : 'text-gray-500'}`}
          >
            {p.fullName || p.name || id}{' '}
            <span className={color} aria-hidden>
              {mark}
            </span>
          </span>
        );
      })}
    </span>
  );
}
