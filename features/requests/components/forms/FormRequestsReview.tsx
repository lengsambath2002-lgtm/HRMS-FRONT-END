'use client';
/**
 * Approvals → Requests: request forms (allowance, trip, attendance correction, ...) waiting for my
 * decision. HR sees the whole company. Filter by form and status, search by name, approve or reject
 * one or many, open one to see the answers, export to Excel.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { DocumentDownload, TaskSquare } from 'iconsax-react';
import { useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import PageHeader from '@/components/management/PageHeader';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { FilterChips, RequestStatus } from '@/components/lists/ListControls';
import { downloadExcel } from '@/lib/api/excel';
import { APPROVAL_EVENT } from '@/lib/deviceRefresh';
import { fmtDay } from '@/lib/listFormat';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { errorMessage } from '@/features/employees/api/management';
import {
  decideFormRequests,
  FormRequest,
  getFormRequest,
  getFormRequestsToReview,
  ReviewStatus
} from '@/features/requests/api/forms';
import FormRequestDialog, { listStatus } from './FormRequestDialog';
import { answerText } from './FormAnswers';
import { useSummary } from './MyFormRequests';
import { FormIcon } from './formLook';

const selectCls =
  'h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200';

export default function FormRequestsReview({
  title,
  above
}: {
  title?: string;
  above?: React.ReactNode;
}) {
  const { t, lang } = useI18n();
  const params = useSearchParams();
  const summary = useSummary();
  const [status, setStatus] = useState<ReviewStatus>('OPEN');
  const [rows, setRows] = useState<FormRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<FormRequest | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    setSelected(new Set());
    getFormRequestsToReview(status)
      .then((r) => setRows(r.data.payload ?? []))
      .catch(() => setError(t('forms.loadFailed')))
      .finally(() => setLoading(false));
  }, [status, t]);
  useEffect(load, [load]);

  // a notification link: /admin/requests?open=<id>
  useEffect(() => {
    const id = Number(params.get('open'));
    if (id)
      getFormRequest(id)
        .then((r) => setOpen(r.data.payload))
        .catch(() => {});
  }, [params]);

  const changed = () =>
    window.dispatchEvent(new CustomEvent(APPROVAL_EVENT, { detail: 'forms' }));

  const forms = useMemo(
    () => Array.from(new Set(rows.map((r) => r.formName))).sort(),
    [rows]
  );
  const q = query.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      (!form || r.formName === form) &&
      (!q ||
        r.user.fullName.toLowerCase().includes(q) ||
        r.user.loginId.toLowerCase().includes(q) ||
        (r.user.department ?? '').toLowerCase().includes(q))
  );

  const decide = async (ids: number[], decision: 'APPROVED' | 'REJECTED') => {
    if (!ids.length) return;
    setBusy(true);
    try {
      const res = await decideFormRequests(ids, decision);
      const { ok, failed } = res.data.payload;
      if (ok)
        toast.success(
          t(
            decision === 'APPROVED'
              ? 'forms.review.approvedN'
              : 'forms.review.rejectedN',
            { n: ok }
          )
        );
      if (failed.length) toast.error(failed[0].error);
      changed();
      load();
    } catch (e) {
      toast.error(errorMessage(e, t('forms.review.failed')));
    } finally {
      setBusy(false);
    }
  };

  const exportXlsx = () => {
    const data = shown.map((r) => {
      const row: Record<string, string> = {
        [t('forms.col.form')]: r.formName,
        [t('forms.col.employee')]: r.user.fullName,
        ID: r.user.loginId,
        [t('forms.col.department')]: r.user.department ?? '',
        [t('forms.col.sent')]: r.submittedAt?.slice(0, 10) ?? ''
      };
      r.fields.forEach((f) => {
        row[form ? f.label : `${r.formName}: ${f.label}`] = answerText(
          f,
          r.values?.[f.key],
          lang,
          t
        );
      });
      row[t('my.status')] = t(`list.status.${listStatus(r.status)}`);
      row[t('forms.col.decidedBy')] = r.decidedBy ?? '';
      return row;
    });
    downloadExcel(
      data,
      `requests_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const columns: Column<FormRequest>[] = [
    {
      key: 'who',
      header: t('forms.col.employee'),
      phone: 'title',
      cell: (r) => (
        <div className="min-w-0">
          <div className="font-medium text-gray-900 dark:text-white">
            {r.user.fullName}
          </div>
          <div className="truncate text-xs font-normal text-gray-500">
            {r.user.department || r.user.loginId}
          </div>
        </div>
      )
    },
    {
      key: 'form',
      header: t('forms.col.request'),
      cell: (r) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <FormIcon color={r.formColor} size={28} />
          <div className="min-w-0">
            <div className="font-medium text-gray-800 dark:text-gray-100">
              {r.formName}
            </div>
            <div className="max-w-[320px] truncate text-xs text-gray-500">
              {summary(r)}
            </div>
          </div>
        </div>
      )
    },
    {
      key: 'step',
      header: t('forms.col.with'),
      wideOnly: true,
      cell: (r) => {
        const turn = r.steps.find((s) => !s.decision);
        const open = r.status === 'PENDING' || r.status === 'IN_APPROVAL';
        return open
          ? turn
            ? `${turn.name} (${turn.level}/${r.steps.length})`
            : t('forms.review.hr')
          : r.decidedBy ?? '—';
      }
    },
    {
      key: 'status',
      header: t('my.status'),
      phone: 'aside',
      cell: (r) => <RequestStatus status={listStatus(r.status)} />
    },
    {
      key: 'sent',
      header: t('forms.col.sent'),
      className: 'whitespace-nowrap text-gray-500',
      cell: (r) => fmtDay(r.submittedAt?.slice(0, 10), lang)
    }
  ];

  const statusOptions = (
    ['OPEN', 'APPROVED', 'REJECTED', 'ALL'] as ReviewStatus[]
  ).map((k) => ({
    key: k,
    label:
      k === 'ALL'
        ? t('list.all')
        : k === 'OPEN'
        ? t('forms.status.open')
        : t(`list.status.${listStatus(k as any)}`),
    count: k === status && !loading ? rows.length : undefined
  }));
  const selectedIds = Array.from(selected).map(Number);

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      <PageHeader
        icon={<TaskSquare size={22} color="#596AF4" variant="Bold" />}
        title={title ?? t('forms.tab')}
        subtitle={t('forms.review.subtitle')}
        actions={
          <button
            type="button"
            onClick={exportXlsx}
            disabled={!shown.length}
            className="inline-flex items-center gap-1.5 rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
          >
            <DocumentDownload size={18} color="currentColor" />
            {t('forms.review.export')}
          </button>
        }
      />
      {above}

      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('forms.review.search')}
          aria-label={t('forms.review.search')}
          className={`${selectCls} sm:w-72`}
        />
        <select
          value={form}
          onChange={(e) => setForm(e.target.value)}
          aria-label={t('forms.col.form')}
          className={selectCls}
        >
          <option value="">{t('forms.review.allForms')}</option>
          {forms.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <FilterChips
          label={t('my.status')}
          options={statusOptions}
          value={status}
          onChange={setStatus}
        />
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
            disabled={busy}
            onClick={() => decide(selectedIds, 'REJECTED')}
            className="rounded-xl border border-red-200 px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
          >
            {t('review.reject')}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => decide(selectedIds, 'APPROVED')}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-40"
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
          status === 'OPEN' && !query && !form
            ? t('forms.review.none')
            : t('list.noneWithStatus')
        }
        onOpen={setOpen}
        openLabel={t('forms.view')}
        selection={{
          selected,
          onChange: setSelected,
          can: (r) => r.canDecide,
          label: (r) => t('review.selectRow', { name: r.user.fullName })
        }}
        actions={[
          {
            label: t('review.approve'),
            ariaLabel: (r) => t('review.approveOne', { name: r.user.fullName }),
            show: (r) => r.canDecide,
            inline: 'solid',
            onPress: (r) => decide([r.id], 'APPROVED')
          },
          {
            label: t('review.reject'),
            ariaLabel: (r) => t('review.rejectOne', { name: r.user.fullName }),
            danger: true,
            show: (r) => r.canDecide,
            inline: 'outline',
            // a rejection usually needs a reason: open the request to write one
            onPress: (r) => setOpen(r)
          }
        ]}
      />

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
            onClick={() => decide(selectedIds, 'APPROVED')}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
          >
            {t('review.approve')}
          </button>
        </div>
      )}

      <FormRequestDialog
        request={open}
        onClose={() => setOpen(null)}
        onChanged={(next) => {
          setOpen(next);
          setRows((list) => list.map((x) => (x.id === next.id ? next : x)));
          changed();
        }}
      />
    </div>
  );
}
