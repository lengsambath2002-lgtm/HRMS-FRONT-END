'use client';
/** My requests → Forms: the requests I sent with HR's forms (allowance, trip, attendance correction, ...). */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Add, DocumentText } from 'iconsax-react';
import { useSearchParams } from 'next/navigation';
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
import { fmtDay } from '@/lib/listFormat';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import {
  FormRequest,
  getFormRequest,
  getMyFormRequests
} from '@/features/requests/api/forms';
import FormRequestDialog, { listStatus } from './FormRequestDialog';
import NewFormRequest from './NewFormRequest';
import { answerText } from './FormAnswers';
import { FormIcon } from './formLook';

type Filter = 'ALL' | 'OPEN' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

/** The first two answers, as the row's one-line summary. */
export function useSummary() {
  const { t, lang } = useI18n();
  return (r: FormRequest) =>
    r.fields
      .filter(
        (f) =>
          f.type !== 'FILE' &&
          r.values?.[f.key] !== undefined &&
          r.values?.[f.key] !== ''
      )
      .slice(0, 2)
      .map((f) => answerText(f, r.values[f.key], lang, t))
      .join(' · ');
}

export default function MyFormRequests({
  title,
  above
}: {
  title?: string;
  above?: React.ReactNode;
}) {
  const { t, lang } = useI18n();
  const params = useSearchParams();
  const summary = useSummary();
  const [rows, setRows] = useState<FormRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [period, setPeriod] = useState<Period>('thisYear');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<FormRequest | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    getMyFormRequests()
      .then((r) => setRows(r.data.payload ?? []))
      .catch(() => setError(t('forms.loadFailed')))
      .finally(() => setLoading(false));
  }, [t]);
  useEffect(load, [load]);

  // a notification link: /requests?type=forms&open=<id>
  useEffect(() => {
    const id = Number(params.get('open'));
    if (id)
      getFormRequest(id)
        .then((r) => setOpen(r.data.payload))
        .catch(() => {});
  }, [params]);

  const isOpen = (r: FormRequest) =>
    r.status === 'PENDING' || r.status === 'IN_APPROVAL';
  // the period is on the day it was sent; the list itself comes in one piece
  const inPeriod = useMemo(() => {
    const [from, to] = periodRange(period);
    return rows.filter((r) => {
      const d = r.submittedAt?.slice(0, 10);
      return !d || (d >= from && d <= to);
    });
  }, [rows, period]);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = {
      ALL: inPeriod.length,
      OPEN: 0,
      APPROVED: 0,
      REJECTED: 0,
      CANCELLED: 0
    };
    inPeriod.forEach((r) => (isOpen(r) ? c.OPEN++ : c[r.status as Filter]++));
    return c;
  }, [inPeriod]);
  const shown = inPeriod.filter(
    (r) =>
      (filter === 'ALL'
        ? true
        : filter === 'OPEN'
        ? isOpen(r)
        : r.status === filter) &&
      matches(
        query,
        r.formName,
        summary(r),
        r.decidedBy,
        fmtDay(r.submittedAt?.slice(0, 10), lang)
      )
  );

  const replace = (next: FormRequest) => {
    setRows((list) => list.map((x) => (x.id === next.id ? next : x)));
    setOpen(next);
  };

  const columns: Column<FormRequest>[] = [
    {
      key: 'form',
      header: t('forms.col.form'),
      phone: 'title',
      cell: (r) => (
        <div className="flex items-center gap-3">
          <FormIcon color={r.formColor} size={32} />
          <div className="min-w-0">
            <div className="font-medium text-gray-900 dark:text-white">
              {r.formName}
            </div>
            <div className="truncate text-xs font-normal text-gray-500">
              {summary(r)}
            </div>
          </div>
        </div>
      )
    },
    {
      key: 'step',
      header: t('forms.col.with'),
      cell: (r) => {
        const turn = r.steps.find((s) => !s.decision);
        return isOpen(r)
          ? turn?.name ?? t('forms.review.hr')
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

  const options = (
    ['ALL', 'OPEN', 'APPROVED', 'REJECTED', 'CANCELLED'] as Filter[]
  )
    .filter((k) => k !== 'CANCELLED' || counts.CANCELLED)
    .map((k) => ({
      key: k,
      label:
        k === 'ALL'
          ? t('list.all')
          : k === 'OPEN'
          ? t('forms.status.open')
          : t(`list.status.${listStatus(k)}`),
      count: counts[k]
    }));

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      <PageHeader
        icon={<DocumentText size={22} color="#596AF4" variant="Bold" />}
        title={title ?? t('nav.myRequests')}
        subtitle={t('forms.my.subtitle')}
        actions={
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <Add size={18} color="currentColor" />
            {t('forms.my.new')}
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
      <div className="mb-3">
        <FilterChips
          label={t('my.status')}
          options={options}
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
          filter !== 'ALL' || query.trim()
            ? t('list.noneWithStatus')
            : rows.length
            ? t('my.noneInPeriod')
            : t('forms.my.none')
        }
        onOpen={setOpen}
        openLabel={t('forms.view')}
      />
      <NewFormRequest
        open={adding}
        onClose={() => setAdding(false)}
        onSent={(r) => {
          setRows((list) => [r, ...list]);
          setFilter('ALL');
        }}
      />
      <FormRequestDialog
        request={open}
        onClose={() => setOpen(null)}
        onChanged={replace}
      />
    </div>
  );
}
