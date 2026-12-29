'use client';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  Buildings2,
  DocumentDownload,
  Hierarchy,
  People
} from 'iconsax-react';
import { confirmAction } from '@/components/ui/confirm';
import PageHeader, { StatusPill } from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import PlatformActivityList from '@/features/platform/components/PlatformActivityList';
import ReasonDialog from '@/features/platform/components/ReasonDialog';
import { ListSkeleton } from '@/components/ui/skeletons';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate, formatDateTime } from '@/lib/i18n/tableKm';
import {
  CompanyDetail,
  CompanyUnit,
  PLANS,
  Plan,
  closeCompany,
  errorMessage,
  exportCompany,
  getCompany,
  reopenCompany,
  updateCompanyPlan
} from '@/features/employees/api/management';

/** Largest employee limit the server stores (a 32-bit int). */
const MAX_LIMIT = 2147483647;

/**
 * The plan form's rules, the same as the server's (lib/server/platform/company-service.ts
 * updatePlan): the employee limit is empty (no limit) or a whole number of at least 1; a trial
 * needs its last day as a real yyyy-mm-dd date. Returns the error keys, empty when valid.
 */
function planErrors(plan: Plan, limit: string, trialEnd: string) {
  const e: { limit?: string; trialEnd?: string } = {};
  const l = limit.trim();
  if (l && (!/^\+?\d+$/.test(l) || Number(l) < 1 || Number(l) > MAX_LIMIT))
    e.limit = 'plat.plan.limitInvalid';
  if (plan === 'TRIAL') {
    const d = trialEnd.trim();
    if (!d) e.trialEnd = 'plat.plan.trialRequired';
    else {
      const [y, m, day] = d.split('-').map(Number);
      const real = new Date(y, (m || 0) - 1, day || 0);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(d) ||
        real.getFullYear() !== y ||
        real.getMonth() !== m - 1 ||
        real.getDate() !== day
      )
        e.trialEnd = 'plat.plan.trialInvalid';
    }
  }
  return e;
}

/**
 * One company, for platform admins: contact details, HR admins, figures and the organization
 * (units, heads, head count). No personal HR data such as leave, salary or attendance.
 */
export default function CompanyDetailPage() {
  const { t, lang } = useI18n();
  const { id } = useParams<{ id: string }>();
  const [company, setCompany] = useState<CompanyDetail | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  // plan dialog
  const [planOpen, setPlanOpen] = useState(false);
  const [plan, setPlan] = useState<Plan>('TRIAL');
  const [limit, setLimit] = useState('');
  const [trialEnd, setTrialEnd] = useState('');
  const [note, setNote] = useState('');
  // plan form errors, shown after Save is pressed (then live while fixing)
  const [planTried, setPlanTried] = useState(false);
  // close dialog
  const [closeOpen, setCloseOpen] = useState(false);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let live = true;
    setError('');
    getCompany(decodeURIComponent(id))
      .then((r) => live && setCompany(r.data.payload))
      .catch(
        (e: any) =>
          live &&
          setError(
            e?.response?.status === 403
              ? t('plat.onlyPlatform')
              : errorMessage(e, t('plat.loadFailed'))
          )
      );
    return () => {
      live = false;
    };
  }, [id, t, version]);

  /** Runs one action, shows the result and reloads the company. */
  const act = async (fn: () => Promise<any>, ok: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      reload();
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openPlan = () => {
    if (!company) return;
    setPlan((company.plan as Plan) || 'STANDARD');
    setLimit(
      company.employeeLimit != null ? String(company.employeeLimit) : ''
    );
    setTrialEnd(company.trialEndsAt ? company.trialEndsAt.slice(0, 10) : '');
    setNote('');
    setPlanTried(false);
    setPlanOpen(true);
  };

  const day = (d?: string | null) =>
    d
      ? formatDate(new Date(d), lang, {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        })
      : '-';

  // children per parent; units whose parent is missing are shown at the top level
  const tree = useMemo(() => {
    const units = company?.units || [];
    const ids = new Set(units.map((u) => u.id));
    const kids = new Map<number | null, CompanyUnit[]>();
    units.forEach((u) => {
      const key = u.parentId != null && ids.has(u.parentId) ? u.parentId : null;
      kids.set(key, [...(kids.get(key) || []), u]);
    });
    return kids;
  }, [company]);

  const backLink = (
    <Link
      href="/platform/companies"
      className="inline-flex min-h-10 items-center gap-1.5 rounded-lg py-1 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ArrowLeft size={16} color="currentColor" aria-hidden />
      {t('plat.detail.back')}
    </Link>
  );

  if (error) {
    return (
      <PageShell width="wide">
        {backLink}
        <ErrorState message={error} onRetry={reload} />
      </PageShell>
    );
  }
  if (!company) {
    return (
      <PageShell width="wide">
        {backLink}
        <ListSkeleton rows={8} columns={1} />
      </PageShell>
    );
  }

  const facts: [string, React.ReactNode][] = [
    [
      t('plat.col.code'),
      <span key="code" className="font-mono">
        {company.code}
      </span>
    ],
    [t('plat.email'), company.contactEmail || '-'],
    [t('plat.phone'), company.contactPhone || '-'],
    [t('plat.address'), company.address || '-'],
    [t('plat.col.registered'), day(company.createdAt)],
    [t('plat.detail.approved'), day(company.approvedAt)],
    [
      t('plat.detail.lastActivity'),
      company.lastActivityAt
        ? formatDateTime(new Date(company.lastActivityAt), lang)
        : t('plat.detail.never')
    ]
  ];

  const figures: [string, number][] = [
    [t('plat.detail.employees'), company.activeEmployeeCount],
    [t('plat.detail.activeUsers'), company.activeUsers30d],
    [t('plat.detail.units'), company.units.length]
  ];

  const renderUnits = (parent: number | null, depth: number): React.ReactNode =>
    (tree.get(parent) || []).map((u) => (
      <React.Fragment key={u.id}>
        <li
          className={`flex items-center justify-between gap-3 border-b border-border py-2.5 text-sm last:border-b-0 ${
            u.active ? '' : 'opacity-70'
          }`}
          style={{ paddingLeft: depth * 20 }}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {depth > 0 && (
                <span aria-hidden className="text-muted-foreground">
                  └
                </span>
              )}
              <span className="break-words font-medium text-foreground">
                {u.name}
              </span>
              {u.type && (
                <Badge tone="neutral">{t(`org.type.${u.type}`)}</Badge>
              )}
              {!u.active && (
                <Badge tone="neutral">{t('plat.detail.inactive')}</Badge>
              )}
            </div>
            <div
              className={`text-xs ${
                u.headName ? 'text-muted-foreground' : 'text-warning-text'
              }`}
            >
              {u.headName
                ? t('plat.detail.head', { name: u.headName })
                : t('plat.detail.noHead')}
            </div>
          </div>
          <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
            <People size={14} color="currentColor" aria-hidden />
            <span aria-hidden>{u.headcount}</span>
            <span className="sr-only">
              {t('plat.detail.headcount')}: {u.headcount}
            </span>
          </span>
        </li>
        {renderUnits(u.id, depth + 1)}
      </React.Fragment>
    ));

  const limitUse = company.employeeLimit
    ? company.activeEmployeeCount / company.employeeLimit
    : 0;
  const errs = planTried ? planErrors(plan, limit, trialEnd) : {};

  const savePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const found = planErrors(plan, limit, trialEnd);
    setPlanTried(true);
    if (found.limit || found.trialEnd) {
      document
        .getElementById(found.limit ? 'plan-limit' : 'plan-trial')
        ?.focus();
      return;
    }
    const ok = await act(
      () =>
        updateCompanyPlan(company.id, {
          plan,
          employeeLimit: limit.trim() ? Number(limit.trim()) : null,
          trialEndsAt: plan === 'TRIAL' ? trialEnd.trim() : null,
          reason: note.trim() || undefined
        }),
      t('plat.plan.saved')
    );
    if (ok) setPlanOpen(false);
  };

  return (
    <PageShell width="wide">
      <PageHeader
        icon={<Buildings2 size={22} variant="Bold" color="currentColor" />}
        title={company.name}
        subtitle={t('plat.detail.subtitle')}
        back={{ href: '/platform/companies', label: t('plat.detail.back') }}
        meta={
          <>
            <StatusPill kind="company" status={company.status} />
            {company.mine && <Badge tone="brand">{t('plat.yours')}</Badge>}
            {company.reason && (
              <span className="basis-full break-words text-sm text-muted-foreground">
                {t('plat.reasonLabel', { reason: company.reason })}
              </span>
            )}
          </>
        }
        actions={
          !company.dataDeletedAt ||
          (!company.mine &&
            (company.status === 'ACTIVE' || company.status === 'SUSPENDED')) ? (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {!company.dataDeletedAt && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    act(
                      () => exportCompany(company.id),
                      t('plat.closing.exported')
                    )
                  }
                >
                  <DocumentDownload
                    size={18}
                    color="currentColor"
                    aria-hidden
                  />
                  {t('plat.closing.export')}
                </Button>
              )}
              {company.status === 'CLOSED' && !company.dataDeletedAt && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={async () =>
                    (await confirmAction(
                      t('plat.closing.reopenConfirm', { name: company.name }),
                      { danger: false, confirmLabel: t('plat.closing.reopen') }
                    )) &&
                    act(
                      () => reopenCompany(company.id),
                      t('plat.closing.reopened', { name: company.name })
                    )
                  }
                >
                  {t('plat.closing.reopen')}
                </Button>
              )}
              {!company.mine &&
                (company.status === 'ACTIVE' ||
                  company.status === 'SUSPENDED') && (
                  <Button
                    variant="danger-outline"
                    disabled={busy}
                    onClick={() => setCloseOpen(true)}
                  >
                    {t('plat.closing.action')}
                  </Button>
                )}
            </div>
          ) : undefined
        }
      />
      {company.status === 'CLOSED' && (
        <Banner tone={company.dataDeletedAt ? 'danger' : 'warning'}>
          {company.dataDeletedAt
            ? t('plat.closing.deleted', { date: day(company.dataDeletedAt) })
            : t('plat.closing.notice', {
                date: day(company.closedAt),
                after: day(company.deleteAfter)
              })}
        </Banner>
      )}

      <Card>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted-foreground">
              {t('plat.plan.title')}
            </p>
            <p className="mt-0.5 text-lg font-semibold text-foreground">
              {company.plan
                ? t(`plat.plan.name.${company.plan}`)
                : t('plat.plan.none')}
            </p>
            <p className="mt-1 text-sm text-secondary-fg">
              {company.employeeLimit
                ? t('plat.plan.used', {
                    n: company.activeEmployeeCount,
                    max: company.employeeLimit
                  })
                : t('plat.plan.usedNoLimit', {
                    n: company.activeEmployeeCount
                  })}
              {company.plan === 'TRIAL' &&
                company.trialEndsAt &&
                ` · ${
                  new Date(company.trialEndsAt) <
                  new Date(new Date().toDateString())
                    ? t('plat.plan.trialOver', {
                        date: day(company.trialEndsAt)
                      })
                    : `${t('plat.plan.trialEnds')}: ${day(company.trialEndsAt)}`
                }`}
            </p>
            {!!company.employeeLimit && (
              <div
                role="progressbar"
                aria-label={t('plat.plan.limit')}
                aria-valuemin={0}
                aria-valuemax={company.employeeLimit}
                aria-valuenow={company.activeEmployeeCount}
                aria-valuetext={t('plat.plan.used', {
                  n: company.activeEmployeeCount,
                  max: company.employeeLimit
                })}
                className="mt-2 h-2 max-w-md overflow-hidden rounded-full bg-gray-200 dark:bg-white/10"
              >
                <div
                  className={`h-full rounded-full ${
                    limitUse >= 1
                      ? 'bg-destructive'
                      : limitUse >= 0.9
                      ? 'bg-amber-500'
                      : 'bg-primary'
                  }`}
                  style={{ width: `${Math.min(100, limitUse * 100)}%` }}
                />
              </div>
            )}
          </div>
          {!company.dataDeletedAt && (
            <Button
              variant="secondary"
              className="self-start sm:self-center"
              onClick={openPlan}
            >
              {t('plat.plan.edit')}
            </Button>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {figures.map(([label, n]) => (
          <Card key={label}>
            <CardContent className="p-3 sm:p-5">
              <p className="text-xs font-medium text-muted-foreground sm:text-sm">
                {label}
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                {n}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('plat.detail.details')}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[minmax(7rem,auto)_1fr] sm:gap-y-2">
              {facts.map(([k, v]) => (
                <React.Fragment key={k}>
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="mb-2 min-w-0 break-words text-foreground sm:mb-0">
                    {v}
                  </dd>
                </React.Fragment>
              ))}
            </dl>

            <h3 className="mb-2 mt-6 text-sm font-semibold text-foreground">
              {t('plat.detail.hrAdmins')}
            </h3>
            {(company.admins || []).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('plat.detail.noAdmins')}
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {(company.admins || []).map((a) => (
                  <li key={a.userId} className="flex justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-foreground">
                        {a.fullName || a.userId}
                      </div>
                      <div className="break-all text-xs text-muted-foreground">
                        {[a.userId, a.email].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    {!a.active && (
                      <Badge tone="neutral" className="self-start">
                        {t('plat.detail.inactive')}
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-col items-start gap-1">
            <CardTitle className="flex items-center gap-2">
              <Hierarchy
                size={18}
                color="currentColor"
                className="text-primary"
                aria-hidden
              />
              {t('plat.detail.org')}
            </CardTitle>
            <CardDescription>{t('plat.detail.orgHelp')}</CardDescription>
          </CardHeader>
          <CardContent>
            {company.units.length === 0 ? (
              <EmptyState
                compact
                icon={<Hierarchy size={32} color="currentColor" />}
                title={t('plat.detail.noUnits')}
              />
            ) : (
              <ul aria-label={t('plat.detail.org')}>{renderUnits(null, 0)}</ul>
            )}
          </CardContent>
        </Card>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">
          {t('plat.detail.history')}
        </h2>
        <PlatformActivityList key={version} orgId={company.id} limit={50} />
      </section>

      {/* Change plan */}
      <Dialog open={planOpen} onOpenChange={setPlanOpen}>
        <DialogContent size="md">
          <form
            noValidate
            onSubmit={savePlan}
            className="flex min-h-0 flex-1 flex-col"
          >
            <DialogHeader>
              <DialogTitle>{t('plat.plan.edit')}</DialogTitle>
            </DialogHeader>
            <DialogBody className="space-y-4 pb-4">
              <FormField label={t('plat.plan.title')} required>
                <NativeSelect
                  value={plan}
                  onChange={(e) => setPlan(e.target.value as Plan)}
                >
                  {PLANS.map((p) => (
                    <option key={p} value={p}>
                      {t(`plat.plan.name.${p}`)}
                    </option>
                  ))}
                </NativeSelect>
              </FormField>
              <FormField
                id="plan-limit"
                label={t('plat.plan.limit')}
                help={t('plat.plan.limitHelp')}
                error={errs.limit ? t(errs.limit) : undefined}
              >
                <Input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  className="tabular-nums"
                />
              </FormField>
              {plan === 'TRIAL' && (
                <FormField
                  id="plan-trial"
                  label={t('plat.plan.trialEnds')}
                  required
                  error={errs.trialEnd ? t(errs.trialEnd) : undefined}
                >
                  <Input
                    type="date"
                    value={trialEnd}
                    onChange={(e) => setTrialEnd(e.target.value)}
                  />
                </FormField>
              )}
              <FormField label={t('plat.plan.note')}>
                <Textarea
                  value={note}
                  maxLength={1000}
                  rows={2}
                  onChange={(e) => setNote(e.target.value)}
                />
              </FormField>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setPlanOpen(false)}
              >
                {t('plat.cancel')}
              </Button>
              <Button type="submit" loading={busy}>
                {t('plat.plan.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Close company, with a reason */}
      <ReasonDialog
        open={closeOpen}
        title={t('plat.closing.title', { name: company.name })}
        help={t('plat.closing.help')}
        confirmLabel={t('plat.closing.action')}
        danger
        busy={busy}
        onClose={() => setCloseOpen(false)}
        onConfirm={(reason) =>
          act(
            () => closeCompany(company.id, reason),
            t('plat.closing.done', { name: company.name })
          )
        }
      />
    </PageShell>
  );
}
