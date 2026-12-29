'use client';
/**
 * Request: everything I sent (leave, overtime, attendance corrections, HR's forms) in one list.
 *   - status is the main filter (segmented: Open / Approved / Rejected / All); type and period are quiet
 *     selects next to the search (a Filters sheet on phones);
 *   - each row says what, how long, when, and where it stands: "Waiting for Dara Kim · Step 1 of 2";
 *   - "New request" is in the header on computers and a floating button on phones (thumb reach);
 *     it opens the form chooser; leave and overtime have their own dialogs.
 * Open one to see its approval line and history, cancel it before the final approval, or send a cancelled /
 * rejected one again.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Add, Calendar, DocumentText } from 'iconsax-react';
import { useRouter, useSearchParams } from 'next/navigation';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import { Button } from '@/components/ui/button';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { RequestStatus } from '@/components/lists/ListControls';
import {
  matches,
  Period,
  PeriodSelect,
  periodRange,
  SearchBox
} from '@/components/lists/RequestFilters';
import { fmtDay } from '@/lib/listFormat';
import { usePhone } from '@/lib/device';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { errorMessage } from '@/features/employees/api/management';
import {
  getMyRequests,
  ListStatus,
  RequestItem,
  StatusCounts
} from '@/features/requests/api/requests';
import type { FormValues } from '@/features/requests/api/forms';
import AddLeave, { LeavePrefill } from '@/features/leave/components/addLeave';
import AddOverTime, {
  OvertimePrefill
} from '@/features/overtime/components/addOverTime';
import FilterSheet, { FilterGroup } from './FilterSheet';
import { whenNoNextUiModal } from '@/lib/ui/overlay';
import RequestDialog, { listStatus } from './RequestDialog';
import NewFormRequest from './forms/NewFormRequest';
import { FormIcon } from './forms/formLook';
import { timeText } from './forms/FormAnswers';
import {
  AttachmentMark,
  hasAttachment,
  KindFilter,
  KindSelect,
  kindFromParams,
  LengthChip,
  lengthText,
  reasonOf,
  StatusTabs,
  StepDots,
  useRowSummary,
  useRowWhen,
  WaitingLine
} from './requestRows';

type Filter = 'ALL' | 'OPEN' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export default function MyRequests() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const phone = usePhone();
  const summary = useRowSummary();
  const whenOf = useRowWhen();
  const [kind, setKind] = useState<KindFilter>(kindFromParams(params));
  const [rows, setRows] = useState<RequestItem[]>([]);
  const [counts, setCounts] = useState<Partial<StatusCounts>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('ALL');
  const [period, setPeriod] = useState<Period>('thisYear');
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [reload, setReload] = useState(false);
  // new requests: the chooser, leave, overtime, or one HR form (with earlier answers to send again)
  const [choosing, setChoosing] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leavePrefill, setLeavePrefill] = useState<LeavePrefill | null>(null);
  const [otOpen, setOtOpen] = useState(false);
  const [otPrefill, setOtPrefill] = useState<OvertimePrefill | null>(null);
  const [formAgain, setFormAgain] = useState<{
    formId: number;
    values: FormValues;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [startDate, endDate] = periodRange(period);
    try {
      const page = await getMyRequests({
        docId: kind,
        status: filter as ListStatus,
        startDate,
        endDate
      });
      setRows(page.items);
      setCounts(page.counts);
    } catch (e) {
      setRows([]);
      setError(t('list.loadFailed', { msg: errorMessage(e) }));
    } finally {
      setLoading(false);
    }
  }, [kind, filter, period, t]);
  useEffect(() => {
    load();
  }, [load, reload]);

  // a notification link: /requests?open=<id>
  useEffect(() => {
    const id = Number(params.get('open'));
    if (id) setOpenId(id);
  }, [params]);

  const changeKind = (k: KindFilter) => {
    setKind(k);
    router.replace(k ? `/requests?doc=${k}` : '/requests', { scroll: false });
  };

  const shown = useMemo(
    () =>
      rows.filter((r) =>
        matches(
          query,
          r.formName,
          summary(r),
          r.decidedBy,
          whenOf(r),
          fmtDay(r.submittedAt?.slice(0, 10), lang)
        )
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rows, query, lang]
  );

  // "Send again" is pressed inside the NextUI request window, which closes at the same time: open
  // the (Radix) leave / overtime dialog only once it is gone (two focus traps loop otherwise)
  const sendAgain = (r: RequestItem) =>
    whenNoNextUiModal(() => openSendAgain(r));
  const openSendAgain = (r: RequestItem) => {
    const v = r.values ?? {};
    if (r.kind === 'LEAVE') {
      setLeavePrefill({
        leaveTypeId: r.leaveTypeId ?? v.leaveTypeId,
        startDate: r.startDate ?? v.startDate,
        endDate: r.endDate ?? v.endDate,
        startShift:
          (r.startShift ?? Number(v.startShift)) === 1 ? 'EVENING' : 'MORNING',
        endShift:
          (r.endShift ?? Number(v.endShift)) === 0 ? 'MORNING' : 'EVENING',
        reason: v.reason
      });
      setLeaveOpen(true);
    } else if (r.kind === 'OVERTIME') {
      setOtPrefill({
        overtimeDate: r.startDate ?? v.overtimeDate,
        startTime: r.startTime ? timeText(r.startTime) : undefined,
        endTime: r.endTime ? timeText(r.endTime) : undefined,
        reason: v.reason
      });
      setOtOpen(true);
    } else if (r.formId) {
      setFormAgain({ formId: r.formId, values: { ...v } });
    }
  };

  /** What it is: form + length (+ paperclip), then the reason or the summary. */
  const whatCell = (r: RequestItem, compact = false) => {
    const reason = reasonOf(r) || summary(r);
    return (
      <div className="flex min-w-0 items-start gap-3">
        <FormIcon color={r.formColor} size={compact ? 36 : 32} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold text-foreground">{r.formName}</span>
            <LengthChip text={lengthText(r, t)} />
            {hasAttachment(r) && <AttachmentMark />}
          </div>
          {reason && (
            <p
              className={`mt-0.5 text-xs font-normal text-muted-foreground ${
                compact ? 'line-clamp-2' : 'line-clamp-1 max-w-[380px]'
              }`}
              title={reason}
            >
              {reason}
            </p>
          )}
        </div>
      </div>
    );
  };

  const columns: Column<RequestItem>[] = [
    {
      // phones: one card body (what, when, where it stands)
      key: 'card',
      header: t('forms.col.request'),
      phone: 'title',
      phoneOnly: true,
      cell: (r) => (
        <div className="space-y-2.5 font-normal">
          {whatCell(r, true)}
          <p className="flex items-center gap-2 pl-12 text-sm tabular-nums text-secondary-fg">
            <Calendar
              size={16}
              color="currentColor"
              aria-hidden
              className="shrink-0 text-muted-foreground"
            />
            <span className="sr-only">{t('rq.when')}: </span>
            {whenOf(r)}
          </p>
          <div className="flex items-center gap-2 pl-12">
            <StepDots r={r} />
            <WaitingLine r={r} />
          </div>
        </div>
      )
    },
    {
      key: 'form',
      header: t('forms.col.request'),
      phone: 'hide',
      cell: (r) => whatCell(r)
    },
    {
      key: 'when',
      header: t('my.date'),
      phone: 'hide',
      className: 'whitespace-nowrap tabular-nums',
      cell: (r) => (
        <div>
          <div className="text-foreground">{whenOf(r)}</div>
          <div className="text-xs text-muted-foreground">
            {t('rq.sentOn', {
              date: fmtDay(r.submittedAt?.slice(0, 10), lang)
            })}
          </div>
        </div>
      )
    },
    {
      key: 'status',
      header: t('my.status'),
      phone: 'aside',
      cell: (r) => (
        <div className="space-y-1">
          <RequestStatus status={listStatus(r.status)} />
          <div className="hidden items-center gap-2 md:flex">
            <StepDots r={r} />
            <WaitingLine r={r} className="max-w-[220px]" />
          </div>
        </div>
      )
    }
  ];

  const statusOptions = // same order as Approve: the states first, "All" last
  (['OPEN', 'APPROVED', 'REJECTED', 'CANCELLED', 'ALL'] as Filter[])
    .filter((k) => k !== 'CANCELLED' || counts.CANCELLED || filter === k)
    .map((k) => ({
      key: k,
      label:
        k === 'ALL'
          ? t('list.all')
          : k === 'OPEN'
          ? t('forms.status.open')
          : t(`list.status.${listStatus(k)}`),
      count: counts[k] ?? (loading ? undefined : 0)
    }));

  const startNew = () =>
    kind === 'leave'
      ? (setLeavePrefill(null), setLeaveOpen(true))
      : kind === 'overtime'
      ? (setOtPrefill(null), setOtOpen(true))
      : setChoosing(true);
  const newLabel =
    kind === 'leave'
      ? t('rf.requestLeave')
      : kind === 'overtime'
      ? t('req.newOvertime')
      : t('forms.my.new');
  // nothing sent yet at all (not just nothing matching the filters)
  const firstTime = filter === 'ALL' && !query.trim() && !counts.ALL;

  const kindSelect = <KindSelect value={kind} onChange={changeKind} />;
  const newButton = (
    <Button onClick={startNew}>
      <Add size={18} color="currentColor" aria-hidden />
      {newLabel}
    </Button>
  );

  return (
    <PageShell width="full" bottomBar={phone === true}>
      <PageHeader
        icon={<DocumentText size={22} color="currentColor" variant="Bold" />}
        title={t('nav.myRequests')}
        subtitle={t('req.mySubtitle')}
        // phones get the floating button below instead (one "New request" on screen at a time)
        actions={phone ? undefined : newButton}
      />
      <section aria-label={t('req.filters')} className="space-y-3">
        {/* 1. the main filter: status */}
        <StatusTabs
          label={t('rq.statusGroup')}
          options={statusOptions}
          value={filter}
          onChange={setFilter}
        />
        {/* 2. quiet filters: computers inline */}
        <div className="hidden flex-wrap items-center gap-2 md:flex">
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder={t('my.search')}
            className="min-w-[220px] max-w-sm flex-1"
          />
          {kindSelect}
          <PeriodSelect value={period} onChange={setPeriod} pastYears={5} />
        </div>
        {/* phones: search + Filters sheet */}
        <div className="flex items-center gap-2 md:hidden">
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder={t('my.search')}
            className="min-w-0 flex-1"
          />
          <FilterSheet
            active={(kind ? 1 : 0) + (period !== 'thisYear' ? 1 : 0)}
          >
            <FilterGroup label={t('rq.kind')}>
              <div className="[&>div]:w-full">{kindSelect}</div>
            </FilterGroup>
            <FilterGroup label={t('review.period')}>
              <div className="[&>div]:w-full">
                <PeriodSelect
                  value={period}
                  onChange={setPeriod}
                  pastYears={5}
                />
              </div>
            </FilterGroup>
          </FilterSheet>
        </div>
      </section>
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
            : counts.ALL
            ? t('my.noneInPeriod')
            : t('forms.my.none')
        }
        emptyIcon={
          firstTime ? (
            <DocumentText size={40} color="currentColor" />
          ) : undefined
        }
        emptyHint={firstTime ? t('req.firstHint') : undefined}
        // phones already show the floating button
        emptyAction={firstTime && !phone ? newButton : undefined}
        onOpen={(r) => setOpenId(r.id)}
        openLabel={t('forms.view')}
      />

      {/* phones: the main action floats above the tab bar, in thumb reach */}
      {phone && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-sticky flex justify-end px-4">
          <Button
            size="lg"
            onClick={startNew}
            className="pointer-events-auto rounded-full px-5 shadow-lg"
          >
            <Add size={20} color="currentColor" aria-hidden />
            {newLabel}
          </Button>
        </div>
      )}

      <NewFormRequest
        open={choosing || !!formAgain}
        formId={formAgain?.formId}
        prefill={formAgain?.values}
        onClose={() => {
          setChoosing(false);
          setFormAgain(null);
        }}
        onBuiltIn={(k) => {
          if (k === 'LEAVE') {
            setLeavePrefill(null);
            setLeaveOpen(true);
          } else {
            setOtPrefill(null);
            setOtOpen(true);
          }
        }}
        onSent={() => {
          setFilter('ALL');
          setReload((v) => !v);
        }}
      />
      {leaveOpen && (
        <AddLeave
          isOpen={leaveOpen}
          setIsOpen={setLeaveOpen}
          setIsReload={setReload}
          prefill={leavePrefill}
        />
      )}
      {otOpen && (
        <AddOverTime
          isOpen={otOpen}
          setIsOpen={setOtOpen}
          setIsReload={setReload}
          prefill={otPrefill}
        />
      )}
      <RequestDialog
        id={openId}
        preview={rows.find((r) => r.id === openId) ?? null}
        onClose={() => setOpenId(null)}
        onChanged={(next) =>
          setRows((list) => list.map((x) => (x.id === next.id ? next : x)))
        }
        onSendAgain={sendAgain}
      />
    </PageShell>
  );
}
