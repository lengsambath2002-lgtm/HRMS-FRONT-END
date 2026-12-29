'use client';
/**
 * Approve → Requests: every request waiting for my decision (leave, overtime, attendance corrections, HR's
 * forms). Built to clear a queue fast:
 *   - the status filter is the one strong control (segmented: Open / Approved / Rejected / All); type,
 *     scope, department and period are quiet selects next to the search (a Filters sheet on phones);
 *   - each row says who, what, how long, when, the reason and whether a file is attached, and whose turn
 *     it is ("Your turn · Step 1 of 2");
 *   - Approve acts at once; Reject asks for an optional reason in a small window (no need to open the
 *     request); both work for one row or for a selection (bulk: each request is decided on its own, so
 *     some may fail: those are listed);
 *   - desktop keyboard: ↑/↓ move between rows, Enter opens, A approves, R rejects, X selects;
 *   - after any decision the list reloads quietly and every badge (sidebar, tab bar, tabs) refreshes.
 * HR admins (and roles that manage leave / overtime) may switch to the whole company, and HR may delete one.
 */
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  Calendar,
  DocumentDownload,
  TaskSquare,
  TickCircle
} from 'iconsax-react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/select';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { RequestStatus } from '@/components/lists/ListControls';
import {
  matches,
  Period,
  PeriodSelect,
  periodRange,
  SearchBox
} from '@/components/lists/RequestFilters';
import { confirmAction } from '@/components/ui/confirm';
import { downloadExcel } from '@/lib/api/excel';
import { refreshApprovalCounts } from '@/lib/deviceRefresh';
import { usePhone } from '@/lib/device';
import { fmtDay } from '@/lib/listFormat';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { whenNoNextUiModal } from '@/lib/ui/overlay';
import { useSidebar } from '@/hooks/useSidebar';
import { errorMessage } from '@/features/employees/api/management';
import { findAllDepartment } from '@/features/org/api/department';
import {
  DecideManyReply,
  decideRequests,
  deleteRequest,
  getApprovals,
  ListStatus,
  RequestItem,
  StatusCounts
} from '@/features/requests/api/requests';
import type { ApprovalCounts } from '@/features/requests/hooks/useApprovalCounts';
import RequestDialog, { listStatus, useIsHr } from './RequestDialog';
import RejectDialog from './RejectDialog';
import FilterSheet, { FilterGroup } from './FilterSheet';
import { answerText } from './forms/FormAnswers';
import { FormIcon } from './forms/formLook';
import {
  AttachmentMark,
  hasAttachment,
  KindFilter,
  KindSelect,
  kindFromParams,
  LengthChip,
  lengthText,
  PersonAvatar,
  reasonOf,
  StatusTabs,
  useRowSummary,
  useRowWhen,
  WaitingLine
} from './requestRows';

type Filter = 'OPEN' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'ALL';
type Scope = 'mine' | 'company';
type Failure = { id: number; name: string; message: string };

const personName = (r: RequestItem) =>
  r.employee?.fullName || r.employee?.loginId || '—';

export default function ApprovalsInbox({
  title,
  above,
  counts: kindCounts
}: {
  title?: string;
  above?: React.ReactNode;
  /** open requests per kind (the tab counts) */
  counts?: ApprovalCounts;
}) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const phone = usePhone(); // Excel export and shortcuts are computer tasks
  const isHr = useIsHr();
  const allowed = useSidebar((s) => s.allowedLabels);
  // the company-wide list: HR, or a role that manages leave / overtime (the server checks it again)
  const mayCompany =
    isHr || !!allowed?.has('leavems') || !!allowed?.has('otms');
  const summary = useRowSummary();
  const whenOf = useRowWhen();
  const [kind, setKind] = useState<KindFilter>(kindFromParams(params));
  const [scope, setScope] = useState<Scope>('mine');
  const [status, setStatus] = useState<Filter>('OPEN');
  const [period, setPeriod] = useState<Period>('recent');
  const [dept, setDept] = useState('');
  const [depts, setDepts] = useState<{ code: string; name: string }[]>([]);
  const [rows, setRows] = useState<RequestItem[]>([]);
  const [counts, setCounts] = useState<Partial<StatusCounts>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [failures, setFailures] = useState<Failure[]>([]);
  // the reject window: which requests, and their people's names
  const [rejecting, setRejecting] = useState<{
    ids: number[];
    names: string[];
  } | null>(null);
  // the request window changed something: reload when it closes
  const dialogChanged = useRef(false);
  // keyboard: the row to focus again after the list reloads (its index)
  const refocus = useRef<number | null>(null);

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
  }, []);

  /** quiet: keep the rows on screen while fetching (after a decision), no skeleton flash */
  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      setError(null);
      setSelected(new Set());
      // open requests are shown whatever their dates; decided ones for the chosen period
      const [startDate, endDate] =
        status === 'OPEN' ? ['', ''] : periodRange(period);
      try {
        const page = await getApprovals({
          docId: kind,
          status: status as ListStatus,
          scope,
          startDate,
          endDate,
          dvsn_CD: dept
        });
        setRows(page.items);
        setCounts(page.counts);
      } catch (e) {
        if (!quiet) setRows([]);
        setError(t('list.loadFailed', { msg: errorMessage(e) }));
      } finally {
        setLoading(false);
      }
    },
    [kind, status, scope, period, dept, t]
  );
  useEffect(() => {
    load();
  }, [load]);

  // keyboard: after a decision the next request takes the decided one's place: focus it
  useEffect(() => {
    if (loading || refocus.current == null) return;
    const i = refocus.current;
    refocus.current = null;
    requestAnimationFrame(() => {
      const list = document.querySelectorAll<HTMLElement>('tr[data-row]');
      list[Math.min(i, list.length - 1)]?.focus();
    });
  }, [rows, loading]);

  // a notification link: /admin/requests?open=<id>
  useEffect(() => {
    const id = Number(params.get('open'));
    if (id) setOpenId(id);
  }, [params]);

  const changeKind = (k: KindFilter) => {
    setKind(k);
    router.replace(k ? `/admin/requests?doc=${k}` : '/admin/requests', {
      scroll: false
    });
  };

  const shown = useMemo(
    () =>
      rows.filter((r) =>
        matches(
          query,
          r.employee?.fullName,
          r.employee?.loginId,
          r.employee?.department,
          r.formName
        )
      ),
    [rows, query]
  );

  const decide = async (
    ids: number[],
    decision: 'APPROVED' | 'REJECTED',
    comment?: string
  ) => {
    if (!ids.length) return false;
    // approving many at once is asked first; rejecting many already went through the reject window
    if (
      ids.length > 1 &&
      decision === 'APPROVED' &&
      !(await confirmAction(t('review.approveConfirm', { n: ids.length })))
    )
      return false;
    setBusy(true);
    setFailures([]);
    try {
      const res = await decideRequests(ids, decision, comment);
      const reply: DecideManyReply = res.data.payload;
      const okCount = reply.okCount ?? reply.ok?.length ?? 0;
      if (okCount)
        toast.success(
          ids.length === 1 && okCount === 1
            ? t(
                decision === 'APPROVED'
                  ? 'forms.review.approved'
                  : 'forms.review.rejected',
                {
                  name: personName(
                    rows.find((r) => r.id === ids[0]) ?? ({} as RequestItem)
                  )
                }
              )
            : t(
                decision === 'APPROVED'
                  ? 'forms.review.approvedN'
                  : 'forms.review.rejectedN',
                { n: okCount }
              )
        );
      if (reply.failed?.length) {
        const byId = new Map(rows.map((r) => [r.id, r]));
        setFailures(
          reply.failed.map((f) => {
            const r = byId.get(Number(f.id));
            return {
              id: Number(f.id),
              name: r ? `${personName(r)} · ${r.formName}` : `#${f.id}`,
              message: f.message || f.error || t('forms.review.failed')
            };
          })
        );
        toast.error(t('req.someFailed', { n: reply.failed.length }));
      }
      refreshApprovalCounts();
      await load(true);
      return true;
    } catch (e) {
      toast.error(errorMessage(e, t('forms.review.failed')));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const askReject = (list: RequestItem[]) => {
    const ok = list.filter((r) => r.canDecide);
    if (!ok.length) return;
    // a Radix window: only once no NextUI window is open or closing (two focus traps crash the page)
    whenNoNextUiModal(() =>
      setRejecting({ ids: ok.map((r) => r.id), names: ok.map(personName) })
    );
  };

  const remove = async (r: RequestItem) => {
    if (
      !(await confirmAction(t('req.deleteConfirm', { name: personName(r) }), {
        confirmLabel: t('leaveAct.delete'),
        danger: true
      }))
    )
      return;
    try {
      const res = await deleteRequest(r.id);
      toast.success(res.data?.message || t('req.deleted'));
      refreshApprovalCounts();
      load(true);
    } catch (e) {
      toast.error(errorMessage(e, t('forms.review.failed')));
    }
  };

  const exportXlsx = () => {
    const list = selected.size
      ? shown.filter((r) => selected.has(r.id))
      : shown;
    const oneForm = new Set(list.map((r) => r.formName)).size === 1;
    const data = list.map((r) => {
      const row: Record<string, string> = {
        [t('forms.col.form')]: r.formName,
        [t('forms.col.employee')]: personName(r),
        ID: r.employee?.loginId ?? '',
        [t('forms.col.department')]: r.employee?.department ?? '',
        [t('my.date')]: whenOf(r),
        [t('forms.col.sent')]: r.submittedAt?.slice(0, 10) ?? ''
      };
      if (r.days != null) row[t('my.days')] = String(r.days);
      if (r.minutes != null)
        row[t('my.duration')] = `${Math.floor(r.minutes / 60)}h ${
          r.minutes % 60
        }m`;
      (r.fields ?? []).forEach((f) => {
        row[oneForm ? f.label : `${r.formName}: ${f.label}`] = answerText(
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
    const [s, e] = periodRange(period);
    downloadExcel(data, `${kind || 'requests'}_${s}_${e}.xlsx`);
  };

  // keyboard on the desktop table (ResponsiveList moves the focus and opens with Enter)
  const onRowKey = (key: string, r: RequestItem) => {
    if (busy) return;
    const index = shown.findIndex((x) => x.id === r.id);
    if (key === 'a' && r.canDecide) {
      refocus.current = index;
      decide([r.id], 'APPROVED');
    } else if (key === 'r' && r.canDecide) {
      refocus.current = index;
      askReject([r]);
    } else if (key === 'x' && r.canDecide) {
      const next = new Set(selected);
      if (next.has(r.id)) next.delete(r.id);
      else next.add(r.id);
      setSelected(next);
    }
  };

  /** What it is: form + length, then the reason (or summary) and a paperclip when a file is attached. */
  const whatCell = (r: RequestItem, compact = false) => {
    const reason = reasonOf(r) || summary(r);
    const len = lengthText(r, t);
    return (
      <div
        className={`flex min-w-0 items-start gap-2.5 ${
          compact ? '' : 'min-w-[190px]'
        }`}
      >
        <FormIcon color={r.formColor} size={compact ? 24 : 28} />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-foreground">{r.formName}</span>
            <LengthChip text={len} />
            {hasAttachment(r) && <AttachmentMark />}
          </div>
          {reason && (
            <p
              className={`mt-0.5 text-xs font-normal text-muted-foreground ${
                compact ? 'line-clamp-2' : 'line-clamp-2 max-w-[320px]'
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

  const whoCell = (r: RequestItem, size = 36) => (
    <div className="flex min-w-0 items-center gap-3 md:min-w-[150px]">
      <PersonAvatar
        name={personName(r)}
        photo={r.employee?.profilePhoto}
        size={size}
      />
      <div className="min-w-0">
        <div className="font-medium text-foreground">{personName(r)}</div>
        <div className="line-clamp-1 text-xs font-normal text-muted-foreground">
          {[r.employee?.department, r.employee?.position]
            .filter(Boolean)
            .join(' · ') || r.employee?.loginId}
        </div>
      </div>
    </div>
  );

  const columns: Column<RequestItem>[] = [
    {
      // phones: one rich card body (who, what, when, reason, whose turn)
      key: 'card',
      header: t('forms.col.request'),
      phone: 'title',
      phoneOnly: true,
      cell: (r) => (
        <div className="space-y-3 font-normal">
          {whoCell(r, 40)}
          {whatCell(r, true)}
          <p className="flex items-center gap-2 text-sm tabular-nums text-secondary-fg">
            <Calendar
              size={16}
              color="currentColor"
              aria-hidden
              className="shrink-0 text-muted-foreground"
            />
            <span className="sr-only">{t('rq.when')}: </span>
            {whenOf(r)}
          </p>
          <WaitingLine r={r} />
        </div>
      )
    },
    {
      key: 'who',
      header: t('forms.col.employee'),
      phone: 'hide',
      cell: (r) => whoCell(r)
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
      className: 'tabular-nums',
      cell: (r) => (
        <div className="min-w-[110px] max-w-[190px]">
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
          <WaitingLine r={r} className="hidden max-w-[180px] md:block" />
        </div>
      )
    }
  ];

  const statusOptions = (
    ['OPEN', 'APPROVED', 'REJECTED', 'CANCELLED', 'ALL'] as Filter[]
  )
    .filter((k) => k !== 'CANCELLED' || counts.CANCELLED || status === k)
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
  const kindCount = (k: KindFilter): number | undefined => {
    if (!kindCounts) return undefined;
    if (k === '') return kindCounts.requests;
    if (k === 'leave') return kindCounts.leave;
    if (k === 'overtime') return kindCounts.overtime;
    return kindCounts.forms;
  };
  const selectedRows = shown.filter((r) => selected.has(r.id));
  const selectedIds = selectedRows.map((r) => r.id);
  const decidable = shown.filter((r) => r.canDecide).length;

  const kindSelect = (
    <KindSelect value={kind} onChange={changeKind} counts={kindCount} />
  );
  const scopeSelect = mayCompany ? (
    <NativeSelect
      aria-label={t('req.scope')}
      value={scope}
      onChange={(e) => setScope(e.target.value as Scope)}
      wrapperClassName="min-w-0 sm:w-48"
    >
      <option value="mine">{t('req.scopeMine')}</option>
      <option value="company">{t('req.scopeCompany')}</option>
    </NativeSelect>
  ) : null;
  const deptSelect = (
    <NativeSelect
      aria-label={t('review.department')}
      value={dept}
      onChange={(e) => setDept(e.target.value)}
      wrapperClassName="min-w-0 sm:w-52"
    >
      <option value="">{t('review.allDepartments')}</option>
      {depts.map((d) => (
        <option key={d.code} value={d.code}>
          {d.name}
        </option>
      ))}
    </NativeSelect>
  );
  // the period only applies to decided requests: hidden while Open is chosen
  const periodSelect =
    status === 'OPEN' ? null : (
      <PeriodSelect value={period} onChange={setPeriod} />
    );
  // phone "Filters" badge: everything in the sheet that is not at its default
  const activeFilters =
    (kind ? 1 : 0) +
    (scope !== 'mine' ? 1 : 0) +
    (dept ? 1 : 0) +
    (status !== 'OPEN' && period !== 'recent' ? 1 : 0);
  const filtered = !!(query.trim() || kind || dept);
  const clearFilters = () => {
    setQuery('');
    setDept('');
    changeKind('');
  };

  const bulkButtons = (
    <>
      <Button
        variant="danger-outline"
        disabled={busy}
        onClick={() => askReject(selectedRows)}
      >
        {t('rq.rejectN', { n: selectedIds.length })}
      </Button>
      <Button
        disabled={busy}
        loading={busy}
        onClick={() => decide(selectedIds, 'APPROVED')}
      >
        <TickCircle size={18} color="currentColor" aria-hidden />
        {t('rq.approveN', { n: selectedIds.length })}
      </Button>
    </>
  );

  // empty Open queue: the good news first, then a way to look further
  const emptyOpen = status === 'OPEN' && !filtered;

  return (
    <PageShell width="full" bottomBar={selected.size > 0}>
      <PageHeader
        icon={<TaskSquare size={22} color="currentColor" variant="Bold" />}
        title={title ?? t('nav.approvals')}
        subtitle={t('req.approveSubtitle')}
        actions={
          phone === false && (
            <Button
              variant="secondary"
              onClick={exportXlsx}
              disabled={!shown.length}
            >
              <DocumentDownload size={18} color="currentColor" aria-hidden />
              {selected.size
                ? t('review.exportSelected', { n: selected.size })
                : t('review.export')}
            </Button>
          )
        }
      />
      {above}

      <section aria-label={t('req.filters')} className="space-y-3">
        {/* 1. the main filter: status */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <StatusTabs
            label={t('rq.statusGroup')}
            options={statusOptions}
            value={status}
            onChange={setStatus}
          />
          {phone === false && decidable > 0 && (
            <p className="hidden text-xs text-muted-foreground xl:block">
              {t('rq.shortcuts')}
            </p>
          )}
        </div>
        {/* 2. quiet filters: search and selects (computers inline) */}
        <div className="hidden flex-wrap items-center gap-2 md:flex">
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder={t('forms.review.search')}
            className="min-w-[220px] max-w-sm flex-1"
          />
          {scopeSelect}
          {kindSelect}
          {deptSelect}
          {periodSelect}
        </div>
        {/* phones: search + a Filters sheet, so the first request is near the top */}
        <div className="flex items-center gap-2 md:hidden">
          <SearchBox
            value={query}
            onChange={setQuery}
            placeholder={t('forms.review.search')}
            className="min-w-0 flex-1"
          />
          <FilterSheet active={activeFilters}>
            {scopeSelect && (
              <FilterGroup label={t('req.scope')}>
                <div className="[&>div]:w-full">{scopeSelect}</div>
              </FilterGroup>
            )}
            <FilterGroup label={t('rq.kind')}>
              <div className="[&>div]:w-full">{kindSelect}</div>
            </FilterGroup>
            <FilterGroup label={t('review.department')}>
              <div className="[&>div]:w-full">{deptSelect}</div>
            </FilterGroup>
            {periodSelect && (
              <FilterGroup label={t('review.period')}>
                <div className="[&>div]:w-full">{periodSelect}</div>
              </FilterGroup>
            )}
          </FilterSheet>
        </div>
      </section>

      {failures.length > 0 && (
        <Banner
          tone="danger"
          title={t('req.failedTitle', { n: failures.length })}
          action={
            <Button variant="ghost" size="sm" onClick={() => setFailures([])}>
              {t('common.close')}
            </Button>
          }
        >
          <ul className="list-disc space-y-0.5 pl-5">
            {failures.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  className="rounded py-1 font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  onClick={() => setOpenId(f.id)}
                >
                  {f.name}
                </button>
                : {f.message}
              </li>
            ))}
          </ul>
        </Banner>
      )}

      <div className="space-y-2">
        {/* computers: the selection bar sits right above the table */}
        {selected.size > 0 && (
          <div className="sticky top-0 z-sticky hidden items-center gap-2 rounded-2xl border border-primary/30 bg-primary-soft px-4 py-2 md:flex">
            <span
              className="text-sm font-medium text-primary-text"
              aria-live="polite"
            >
              {t('review.selected', { n: selected.size })}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelected(new Set())}
            >
              {t('rq.clearSelection')}
            </Button>
            <div className="ml-auto flex items-center gap-2">{bulkButtons}</div>
          </div>
        )}

        <ResponsiveList
          rows={shown}
          columns={columns}
          rowKey={(r) => r.id}
          loading={loading}
          error={error}
          onRetry={() => load()}
          empty={
            emptyOpen
              ? t('rq.emptyTitle')
              : filtered
              ? t('rq.emptyFiltered')
              : t('list.noneWithStatus')
          }
          emptyIcon={
            emptyOpen ? (
              <TickCircle size={44} color="currentColor" variant="Bulk" />
            ) : undefined
          }
          emptyHint={emptyOpen ? t('rq.emptyHint') : undefined}
          emptyAction={
            filtered ? (
              <Button variant="secondary" onClick={clearFilters}>
                {t('rq.clearFilters')}
              </Button>
            ) : emptyOpen && mayCompany && scope === 'mine' ? (
              <Button variant="secondary" onClick={() => setScope('company')}>
                {t('rq.emptyCompany')}
              </Button>
            ) : undefined
          }
          onOpen={(r) => setOpenId(r.id)}
          openLabel={t('forms.view')}
          onRowKey={phone === false ? onRowKey : undefined}
          selection={{
            selected,
            onChange: setSelected,
            can: (r) => r.canDecide,
            label: (r) => t('review.selectRow', { name: personName(r) })
          }}
          actions={[
            {
              // opens a small window for an optional reason: the ellipsis says a step follows
              label: t('req.rejectEllipsis'),
              ariaLabel: (r) => t('review.rejectOne', { name: personName(r) }),
              danger: true,
              show: (r) => r.canDecide,
              inline: 'outline',
              disabled: () => busy,
              onPress: (r) => askReject([r])
            },
            {
              label: t('review.approve'),
              ariaLabel: (r) => t('review.approveOne', { name: personName(r) }),
              show: (r) => r.canDecide,
              inline: 'solid',
              disabled: () => busy,
              onPress: (r) => decide([r.id], 'APPROVED')
            },
            {
              label: t('leaveAct.delete'),
              ariaLabel: (r) => `${t('leaveAct.delete')}: ${personName(r)}`,
              danger: true,
              show: (r) => isHr && !r.mine,
              onPress: remove
            }
          ]}
        />
      </div>

      {/* phones: the bulk bar sticks above the tab bar */}
      {selected.size > 0 && (
        <div
          className={`fixed inset-x-0 z-sticky flex flex-wrap items-center gap-2 border-t border-border bg-background/95 px-4 pt-3 shadow-sm backdrop-blur md:hidden ${
            phone
              ? 'bottom-[calc(4rem+env(safe-area-inset-bottom))] pb-3'
              : 'bottom-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))]'
          }`}
        >
          <span
            className="mr-auto text-sm font-medium text-secondary-fg"
            aria-live="polite"
          >
            {t('review.selected', { n: selected.size })}
          </span>
          <div className="flex gap-2 [&>*]:min-h-11">{bulkButtons}</div>
        </div>
      )}

      <RejectDialog
        open={!!rejecting}
        names={rejecting?.names ?? []}
        busy={busy}
        onClose={() => setRejecting(null)}
        onConfirm={async (comment) => {
          if (!rejecting) return;
          const ok = await decide(rejecting.ids, 'REJECTED', comment);
          if (ok) setRejecting(null);
        }}
      />

      <RequestDialog
        id={openId}
        preview={rows.find((r) => r.id === openId) ?? null}
        onClose={() => {
          setOpenId(null);
          // a decision inside the window: the counts on the chips and the queue are fresh again
          if (dialogChanged.current) {
            dialogChanged.current = false;
            load(true);
          }
        }}
        onChanged={(next) => {
          setRows((list) => list.map((x) => (x.id === next.id ? next : x)));
          dialogChanged.current = true;
          refreshApprovalCounts();
        }}
        onDeleted={() => {
          refreshApprovalCounts();
          load(true);
        }}
      />
    </PageShell>
  );
}
