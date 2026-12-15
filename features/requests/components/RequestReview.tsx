'use client';
/**
 * HR / managers: review leave or overtime requests. Search, department and period filters, status
 * chips with counts, bulk approve / reject, a detail view, Excel export, and delete (HR only).
 * Cards on phones, a table on larger screens (components/lists).
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import {
  Clock,
  DocumentDownload,
  SearchNormal1,
  TaskSquare
} from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { FilterChips, RequestStatus } from '@/components/lists/ListControls';
import LeaveDetail from '@/features/leave/components/leaveDetail';
import OverTimeDetail from '@/features/overtime/components/overTimeDetail';
import EditOvertimeTime, {
  EditableOvertime
} from '@/features/overtime/components/EditOvertimeTime';
import { confirmAction } from '@/components/ui/confirm';
import {
  deleteLeaveAsHr,
  leaveManagementList,
  upDateStatusLeave
} from '@/features/leave/api/leaveManage';
import {
  allOverTimeRuquest,
  deleteOvertimeAsHr,
  upDateNewStatusOvertime
} from '@/features/overtime/api/overTime';
import { leavesTypes } from '@/features/leave/api/leave';
import { findAllDepartment } from '@/features/org/api/department';
import { downloadExcel } from '@/lib/api/excel';
import { errorMessage } from '@/features/employees/api/management';
import {
  refreshLeavePendingCount,
  refreshOvertimePendingCount
} from '@/lib/deviceRefresh';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { usePhone } from '@/lib/device';
import {
  fmtDay,
  fmtRange,
  fmtTime,
  fmtWeekday,
  isoDay
} from '@/lib/listFormat';

type Kind = 'leave' | 'overtime';
type Person = {
  fullName?: string;
  name?: string;
  loginId?: string;
  internal_id?: string;
  position?: string;
  department?: { name?: string } | null;
};
type Row = {
  id: number;
  user?: Person;
  status: string;
  reason?: string;
  approver?: Person[];
  managerApproved?: { loginId: string; fullName?: string }[];
  managerRejected?: { loginId: string; fullName?: string }[];
  // leave
  leaveTypeId?: string;
  startDate?: string;
  endDate?: string;
  workDayFraction?: number;
  appliedDate?: string;
  // overtime
  overtimeDate?: string;
  startTime?: string;
  endTime?: string;
  duration?: string;
  overTimeType?: string;
  requestDate?: string;
};
type Filter =
  | 'ALL'
  | 'REQUEST'
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'CANCELLED';
type Period = 'recent' | 'thisMonth' | 'lastMonth' | 'thisYear';

const OPEN = new Set(['REQUEST', 'PENDING']);

function periodRange(p: Period): [string, string] {
  const now = new Date();
  const y = now.getFullYear(),
    m = now.getMonth();
  if (p === 'thisMonth')
    return [isoDay(new Date(y, m, 1)), isoDay(new Date(y, m + 1, 0))];
  if (p === 'lastMonth')
    return [isoDay(new Date(y, m - 1, 1)), isoDay(new Date(y, m, 0))];
  if (p === 'thisYear') return [`${y}-01-01`, `${y}-12-31`];
  // recent and upcoming: a month back, three months ahead
  return [
    isoDay(new Date(y, m, now.getDate() - 30)),
    isoDay(new Date(y, m + 3, now.getDate()))
  ];
}

const personName = (p?: Person) => p?.fullName || p?.name || p?.loginId || '—';

export default function RequestReview({
  kind,
  title,
  above
}: {
  kind: Kind;
  /** Page title instead of "Leave requests" / "Overtime requests" (the Approval page). */
  title?: string;
  /** Shown between the page header and the filters (the Approval page's Leave | Overtime switch). */
  above?: React.ReactNode;
}) {
  const { t, lang } = useI18n();
  const phone = usePhone(); // Excel export is a computer task
  const leave = kind === 'leave';
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [period, setPeriod] = useState<Period>('recent');
  const [dept, setDept] = useState('');
  const [depts, setDepts] = useState<{ code: string; name: string }[]>([]);
  const [query, setQuery] = useState('');
  const [types, setTypes] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  const [openId, setOpenId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<EditableOvertime | null>(null);
  // Only HR admins may change overtime times (the backend checks the HR_ADMIN role too).
  const userRoles = useSelector((s: RootState) => s.usersLMS.userRole);
  const isHr = Array.isArray(userRoles) && userRoles.includes('HR_ADMIN');

  useEffect(() => {
    findAllDepartment()
      .then((r: any) =>
        setDepts(
          (r?.data?.payload ?? [])
            .filter((d: any) => d?.departmentCode)
            .map((d: any) => ({
              code: d.departmentCode,
              name: d.name || d.departmentName || d.departmentCode
            }))
            .sort((a: any, b: any) => a.name.localeCompare(b.name))
        )
      )
      .catch(() => {});
    if (leave)
      leavesTypes()
        .then((r: any) => {
          const map: Record<string, string> = {};
          (r?.data?.payload ?? []).forEach((x: any) => (map[x.id] = x.name));
          setTypes(map);
        })
        .catch(() => {});
  }, [leave]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [startDate, endDate] = periodRange(period);
    const request = {
      startDate,
      endDate,
      pageable: { page: 0, size: 1000, sort: 'DESC' },
      dvsn_CD: dept
    };
    try {
      const r: any = leave
        ? await leaveManagementList(request)
        : await allOverTimeRuquest(request);
      if (!r?.data) throw r;
      const p = r.data.payload ?? {};
      const list: Row[] = p.data ?? [];
      setRows(list);
      setSelected(new Set());
    } catch (e) {
      setRows([]);
      setError(t('list.loadFailed', { msg: errorMessage(e) }));
    } finally {
      setLoading(false);
    }
  }, [period, dept, leave, t]);

  useEffect(() => {
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: rows.length };
    rows.forEach((r) => (c[r.status] = (c[r.status] ?? 0) + 1));
    return c;
  }, [rows]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => filter === 'ALL' || r.status === filter)
      .filter(
        (r) =>
          !q ||
          [r.user?.fullName, r.user?.name, r.user?.loginId, r.user?.internal_id]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
      )
      .sort((a, b) => {
        // open requests first, then the newest
        const o = Number(OPEN.has(b.status)) - Number(OPEN.has(a.status));
        if (o) return o;
        const da = (leave ? a.startDate : a.overtimeDate) || '';
        const db = (leave ? b.startDate : b.overtimeDate) || '';
        return db.localeCompare(da);
      });
  }, [rows, filter, query, leave]);

  const afterChange = () => {
    (leave ? refreshLeavePendingCount : refreshOvertimePendingCount)();
    load();
  };

  const decide = async (ids: number[], status: 'ACCEPTED' | 'REJECTED') => {
    if (!ids.length) return;
    const ok = await confirmAction(
      t(
        status === 'ACCEPTED'
          ? 'review.approveConfirm'
          : 'review.rejectConfirm',
        { n: ids.length }
      ),
      { danger: status === 'REJECTED' }
    );
    if (!ok) return;
    setBusy(true);
    try {
      if (leave) await upDateStatusLeave(status, ids);
      else await upDateNewStatusOvertime(ids, status);
      toast.success(
        t(status === 'ACCEPTED' ? 'review.approved' : 'review.rejected', {
          n: ids.length
        })
      );
      afterChange();
    } catch (e) {
      toast.error(t('leaveAct.failed', { msg: errorMessage(e) }));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: Row) => {
    if (
      !(await confirmAction(
        t(leave ? 'leaveAct.deleteConfirm' : 'review.otDeleteConfirm', {
          name: personName(r.user)
        }),
        { danger: true }
      ))
    )
      return;
    try {
      if (leave) await deleteLeaveAsHr(r.id);
      else await deleteOvertimeAsHr(r.id);
      toast.success(t(leave ? 'leaveAct.deleted' : 'review.otDeleted'));
      afterChange();
    } catch (e) {
      toast.error(t('leaveAct.failed', { msg: errorMessage(e) }));
    }
  };

  const typeName = (id?: string) =>
    (id && types[id]) ||
    (id ?? '')
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/^\w/, (c) => c.toUpperCase()) ||
    '—';

  const employee: Column<Row> = {
    key: 'employee',
    header: t('review.employee'),
    phone: 'title',
    cell: (r) => (
      <div className="min-w-0">
        <div className="font-medium text-gray-900 dark:text-white">
          {personName(r.user)}
        </div>
        <div className="truncate text-xs font-normal text-gray-500">
          {[r.user?.department?.name, r.user?.position]
            .filter(Boolean)
            .join(' · ') || r.user?.loginId}
        </div>
      </div>
    )
  };
  const status: Column<Row> = {
    key: 'status',
    header: t('my.status'),
    phone: 'aside',
    cell: (r) => <RequestStatus status={r.status} />
  };
  const approvers: Column<Row> = {
    key: 'approvers',
    header: t('my.approvers'),
    // hidden on narrower desktops so the table fits; the request detail still shows them
    wideOnly: true,
    cell: (r) => <Approvers row={r} />
  };

  const columns: Column<Row>[] = leave
    ? [
        employee,
        {
          key: 'dates',
          header: t('my.dates'),
          className: 'whitespace-nowrap',
          cell: (r) => fmtRange(r.startDate, r.endDate, lang)
        },
        {
          key: 'type',
          header: t('my.type'),
          className: 'whitespace-nowrap',
          cell: (r) => typeName(r.leaveTypeId)
        },
        {
          key: 'days',
          header: t('my.days'),
          cell: (r) => String(r.workDayFraction ?? '—')
        },
        approvers,
        status
      ]
    : [
        employee,
        {
          key: 'date',
          header: t('my.date'),
          className: 'whitespace-nowrap',
          cell: (r) =>
            `${fmtWeekday(r.overtimeDate, lang)} ${fmtDay(
              r.overtimeDate,
              lang
            )}`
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
        approvers,
        status
      ];

  const exportExcel = () => {
    const data = (
      selected.size ? shown.filter((r) => selected.has(r.id)) : shown
    ).map((r) => {
      const base: Record<string, string> = {
        [t('review.employee')]: personName(r.user),
        ID: r.user?.internal_id || r.user?.loginId || '',
        [t('review.department')]: r.user?.department?.name || ''
      };
      if (leave) {
        base[t('my.type')] = typeName(r.leaveTypeId);
        base[t('my.dates')] = fmtRange(r.startDate, r.endDate, lang);
        base[t('my.days')] = String(r.workDayFraction ?? '');
      } else {
        base[t('my.date')] = fmtDay(r.overtimeDate, lang);
        base[t('my.time')] = `${fmtTime(r.startTime)} – ${fmtTime(r.endTime)}`;
        base[t('my.duration')] = r.duration || '';
        base[t('my.type')] = r.overTimeType
          ? t(`my.otType.${r.overTimeType}`)
          : '';
      }
      base[t('my.reason')] = r.reason || '';
      base[t('my.status')] = t(`list.status.${r.status}`);
      return base;
    });
    const [s, e] = periodRange(period);
    downloadExcel(
      data,
      `${leave ? 'leave' : 'overtime'}_requests_${s}_${e}.xlsx`
    );
  };

  const selectedIds = Array.from(selected).map(Number);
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
  const selectCls =
    'h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200';

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      <PageHeader
        icon={
          leave ? (
            <TaskSquare size={22} color="#596AF4" variant="Bold" />
          ) : (
            <Clock size={22} color="#596AF4" variant="Bold" />
          )
        }
        title={title ?? t(leave ? 'nav.leavems' : 'nav.otms')}
        subtitle={t(leave ? 'review.leaveSubtitle' : 'review.otSubtitle')}
        actions={
          phone === false && (
            <button
              type="button"
              onClick={exportExcel}
              disabled={!shown.length}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
            >
              <DocumentDownload size={18} color="currentColor" />
              {selected.size
                ? t('review.exportSelected', { n: selected.size })
                : t('review.export')}
            </button>
          )
        }
      />

      {above}

      {/* filters */}
      {/* phones: search on its own row, department and period side by side under it */}
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <label className="relative col-span-2 block sm:col-span-1">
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
            className={`${selectCls} w-full pl-9`}
          />
        </label>
        <select
          aria-label={t('review.department')}
          value={dept}
          onChange={(e) => setDept(e.target.value)}
          className={`${selectCls} min-w-0 truncate`}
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
          onChange={(e) => setPeriod(e.target.value as Period)}
          className={`${selectCls} min-w-0 truncate`}
        >
          {(['recent', 'thisMonth', 'lastMonth', 'thisYear'] as Period[]).map(
            (p) => (
              <option key={p} value={p}>
                {t(`review.periods.${p}`)}
              </option>
            )
          )}
        </select>
      </div>

      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <FilterChips
          label={t('my.status')}
          options={statusOptions}
          value={filter}
          onChange={setFilter}
        />
        {/* bulk actions, once something is selected (phones: the bar at the bottom) */}
        <div
          className={`hidden items-center gap-2 ${
            selected.size ? 'md:flex' : ''
          }`}
        >
          <span className="text-sm text-gray-500">
            {t('review.selected', { n: selected.size })}
          </span>
          <button
            type="button"
            disabled={!selected.size || busy}
            onClick={() => decide(selectedIds, 'REJECTED')}
            className="rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t('review.reject')}
          </button>
          <button
            type="button"
            disabled={!selected.size || busy}
            onClick={() => decide(selectedIds, 'ACCEPTED')}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {t('review.approve')}
          </button>
        </div>
      </div>

      <ResponsiveList
        rows={shown}
        columns={columns}
        rowKey={(r) => r.id}
        loading={loading}
        error={error}
        onRetry={load}
        empty={
          filter === 'ALL' && !query
            ? t('review.none')
            : t('list.noneWithStatus')
        }
        onOpen={(r) => setOpenId(r.id)}
        selection={{
          selected,
          onChange: setSelected,
          can: (r) => OPEN.has(r.status),
          label: (r) => t('review.selectRow', { name: personName(r.user) })
        }}
        actions={[
          {
            label: t('review.approve'),
            ariaLabel: (r) =>
              t('review.approveOne', { name: personName(r.user) }),
            show: (r) => OPEN.has(r.status),
            inline: 'solid',
            onPress: (r) => decide([r.id], 'ACCEPTED')
          },
          {
            label: t('review.reject'),
            ariaLabel: (r) =>
              t('review.rejectOne', { name: personName(r.user) }),
            danger: true,
            show: (r) => OPEN.has(r.status),
            inline: 'outline',
            onPress: (r) => decide([r.id], 'REJECTED')
          },
          {
            label: t('otEdit.action'),
            ariaLabel: (r: Row) =>
              t('otEdit.actionOne', { name: personName(r.user) }),
            // HR corrects the times while the request is still in approval
            show: (r: Row) => !leave && isHr && OPEN.has(r.status),
            onPress: (r: Row) =>
              setEditing({
                id: r.id,
                name: personName(r.user),
                overtimeDate: r.overtimeDate,
                startTime: r.startTime,
                endTime: r.endTime,
                overTimeType: r.overTimeType
              })
          },
          {
            label: t('leaveAct.delete'),
            ariaLabel: (r: Row) =>
              `${t('leaveAct.delete')}: ${personName(r.user)}`,
            danger: true,
            onPress: remove
          }
        ]}
      />

      {/* phones: a bar at the bottom while something is selected */}
      {selected.size > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-gray-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-gray-800 dark:bg-gray-900/95 md:hidden">
          <span className="mr-auto text-sm text-gray-600 dark:text-gray-300">
            {t('review.selected', { n: selected.size })}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => decide(selectedIds, 'REJECTED')}
            className="rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-600"
          >
            {t('review.reject')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => decide(selectedIds, 'ACCEPTED')}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
          >
            {t('review.approve')}
          </button>
        </div>
      )}

      {openId !== null && leave && (
        <LeaveDetail
          isOpen
          setIsOpen={(v: boolean) => !v && setOpenId(null)}
          param={openId}
          mode="view"
          setIsReload={() => afterChange()}
          refreshData={afterChange}
          type="leavems"
        />
      )}
      {!leave && (
        <EditOvertimeTime
          value={editing}
          onClose={() => setEditing(null)}
          onSaved={load}
        />
      )}
      {openId !== null && !leave && (
        <OverTimeDetail
          isOpen
          setIsOpen={(v: boolean) => !v && setOpenId(null)}
          param={openId}
          refreshData={afterChange}
          type="otms"
        />
      )}
    </div>
  );
}

function Approvers({ row }: { row: Row }) {
  const ok = new Set((row.managerApproved ?? []).map((m) => m.loginId));
  const no = new Set((row.managerRejected ?? []).map((m) => m.loginId));
  // everyone on the request: still to decide, and those who already approved or rejected it
  const seen = new Set<string>();
  const list: Person[] = [
    ...(row.approver ?? []),
    ...(row.managerApproved ?? []),
    ...(row.managerRejected ?? [])
  ].filter((p) => {
    const id = p.loginId || personName(p);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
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
            {personName(p)}{' '}
            <span className={color} aria-hidden>
              {mark}
            </span>
          </span>
        );
      })}
    </span>
  );
}
