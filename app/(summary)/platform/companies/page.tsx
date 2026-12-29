'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useState } from 'react';
import { Pagination } from '@nextui-org/react';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';
import { Buildings2, ShieldSecurity } from 'iconsax-react';
import PageHeader, { StatusPill } from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { SearchBox } from '@/components/lists/RequestFilters';
import PlatformAdmins from '@/features/platform/components/PlatformAdmins';
import PlatformActivityList from '@/features/platform/components/PlatformActivityList';
import ReasonDialog from '@/features/platform/components/ReasonDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Fieldset, FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';
import { TONE_DOT, statusTone } from '@/lib/ui/status';
import {
  Company,
  approveCompany,
  errorMessage,
  getCompanyStats,
  searchCompanies,
  reactivateCompany,
  resetCompanyUserPassword,
  rejectCompany,
  suspendCompany,
  updateCompany
} from '@/features/employees/api/management';

type Stats = {
  active: number;
  pending: number;
  suspended: number;
  rejected: number;
  closed?: number;
  employees: number;
  activeUsers30d?: number;
  signupsByWeek?: { weekStart: string; count: number }[];
};

const PAGE_SIZE = 20;

type Status = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'REJECTED' | 'CLOSED';
const STATUSES: Status[] = [
  'PENDING',
  'ACTIVE',
  'SUSPENDED',
  'REJECTED',
  'CLOSED'
];

/**
 * Company management for platform admins: review sign-ups, edit, suspend, reset an HR admin's
 * password. Three page tabs: Companies (status cards = the filter, search, list), Activity, Admins.
 */
export default function CompaniesPage() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const [section, setSection] = useState('companies');
  const [companies, setCompanies] = useState<Company[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [tab, setTab] = useState('PENDING');
  const [q, setQ] = useState('');
  // the search sent to the server, a moment after typing stops
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [forbidden, setForbidden] = useState(false);
  // bumped after every change, so the activity lists reload
  const [version, setVersion] = useState(0);

  const [editing, setEditing] = useState<Company | null>(null);
  const [form, setForm] = useState({
    name: '',
    code: '',
    contactEmail: '',
    contactPhone: '',
    address: ''
  });
  const [reasonFor, setReasonFor] = useState<{
    company: Company;
    action: 'reject' | 'suspend';
  } | null>(null);
  const [resetFor, setResetFor] = useState<Company | null>(null);
  const [resetUser, setResetUser] = useState('');
  const [activityFor, setActivityFor] = useState<Company | null>(null);
  const [busy, setBusy] = useState(false);

  const fmt = (d?: string) =>
    d
      ? formatDate(new Date(d), lang, {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        })
      : '-';

  useEffect(() => {
    const id = setTimeout(() => {
      setQuery(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(id);
  }, [q]);

  // Search and paging happen on the server, so the list stays fast with many companies.
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, s] = await Promise.all([
        searchCompanies({
          status: tab === 'ALL' ? undefined : tab,
          q: query,
          page: page - 1,
          size: PAGE_SIZE
        }),
        getCompanyStats()
      ]);
      const body = list.data.payload || {};
      setCompanies(body.content || []);
      setPages(Math.max(1, body.pagination?.total_pages || 1));
      setStats(s.data.payload);
      setListError(null);
    } catch (e: any) {
      if (e?.response?.status === 403) setForbidden(true);
      else setListError(errorMessage(e, t('plat.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [t, tab, query, page]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = companies;
  const changeTab = (k: string) => {
    setTab(k);
    setPage(1);
  };
  const maxWeek = Math.max(
    1,
    ...(stats?.signupsByWeek || []).map((w) => w.count)
  );

  const act = async (fn: () => Promise<any>, ok: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      load();
      setVersion((v) => v + 1);
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (c: Company) => {
    setEditing(c);
    setForm({
      name: c.name || '',
      code: c.code || '',
      contactEmail: c.contactEmail || '',
      contactPhone: c.contactPhone || '',
      address: c.address || ''
    });
  };

  const openReset = (c: Company) => {
    const first = (c.admins || []).find((a) => a.active && a.email);
    setResetFor(c);
    setResetUser(first?.userId || '');
  };

  const approve = async (c: Company) =>
    (await confirmAction(t('plat.approveConfirm', { name: c.name }), {
      danger: false,
      confirmLabel: t('plat.approve')
    })) &&
    act(() => approveCompany(c.id), t('plat.approved', { name: c.name }));

  const reactivate = async (c: Company) =>
    (await confirmAction(t('plat.reactivateConfirm', { name: c.name }), {
      danger: false,
      confirmLabel: t('plat.reactivate')
    })) &&
    act(() => reactivateCompany(c.id), t('plat.reactivated', { name: c.name }));

  if (forbidden) {
    return (
      <PageShell width="full">
        <EmptyState
          icon={<ShieldSecurity size={40} color="currentColor" />}
          title={t('plat.onlyPlatform')}
        />
      </PageShell>
    );
  }

  const columns: Column<Company>[] = [
    {
      key: 'company',
      header: t('plat.col.company'),
      phone: 'title',
      cell: (c) => (
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
            <span className="break-words">{c.name}</span>
            {c.mine && <Badge tone="brand">{t('plat.yours')}</Badge>}
          </div>
          <div className="break-words text-xs font-normal text-muted-foreground">
            {[c.contactPhone, c.address].filter(Boolean).join(' · ') || c.id}
          </div>
          {c.reason && (
            <p className="mt-1 max-w-[22rem] break-words text-xs font-normal text-secondary-fg">
              {t('plat.reasonLabel', { reason: c.reason })}
            </p>
          )}
        </div>
      )
    },
    {
      key: 'status',
      header: t('plat.col.status'),
      phone: 'aside',
      cell: (c) => <StatusPill kind="company" status={c.status} />
    },
    {
      key: 'code',
      header: t('plat.col.code'),
      cell: (c) => <span className="font-mono text-xs">{c.code}</span>
    },
    {
      key: 'admin',
      header: t('plat.col.admin'),
      cell: (c) => (
        <>
          <div>{c.adminName || '-'}</div>
          {(c.adminEmail || c.contactEmail) && (
            <div className="break-all text-xs text-muted-foreground">
              {c.adminEmail || c.contactEmail}
            </div>
          )}
        </>
      )
    },
    {
      key: 'employees',
      header: t('plat.col.employees'),
      className: 'text-right tabular-nums',
      cell: (c) => <span className="tabular-nums">{c.employeeCount}</span>
    },
    {
      key: 'registered',
      header: t('plat.col.registered'),
      className: 'whitespace-nowrap',
      cell: (c) => <span className="tabular-nums">{fmt(c.createdAt)}</span>
    }
  ];

  const emptyText =
    tab === 'PENDING' ? t('plat.emptyPending') : t('plat.empty');
  const resetAdmins = (resetFor?.admins || []).filter((a) => a.active);
  const count = (s: Status | 'ALL') =>
    !stats
      ? null
      : s === 'ALL'
      ? STATUSES.reduce(
          (n, x) => n + (stats[x.toLowerCase() as Lowercase<Status>] ?? 0),
          0
        )
      : stats[s.toLowerCase() as Lowercase<Status>] ?? 0;

  return (
    <PageShell width="full">
      <PageHeader
        icon={<Buildings2 size={22} variant="Bold" color="currentColor" />}
        title={t('plat.title')}
        subtitle={t('plat.subtitle')}
      />

      <Tabs value={section} onValueChange={setSection}>
        <TabsList variant="underline" aria-label={t('plat.tabs.label')}>
          <TabsTrigger
            value="companies"
            count={stats?.pending ?? 0}
            countLabel={t('nav.waiting', { n: stats?.pending ?? 0 })}
          >
            {t('plat.tabs.companies')}
          </TabsTrigger>
          <TabsTrigger value="activity">{t('plat.tabs.activity')}</TabsTrigger>
          <TabsTrigger value="admins">{t('plat.tabs.admins')}</TabsTrigger>
        </TabsList>

        <TabsContent value="companies" className="space-y-4 sm:space-y-5">
          {/* the status cards are the filter (one choice at a time) */}
          <div
            role="group"
            aria-label={t('plat.statusFilter')}
            className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6"
          >
            {[...STATUSES, 'ALL' as const].map((s) => {
              const on = tab === s;
              const n = count(s);
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={on}
                  onClick={() => changeTab(s)}
                  className={`flex min-h-10 flex-col items-start rounded-2xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:p-4 ${
                    on
                      ? 'border-primary bg-primary-soft'
                      : 'border-border bg-background hover:shadow-sm'
                  }`}
                >
                  <span
                    className={`flex items-center gap-1.5 text-xs ${
                      on
                        ? 'font-semibold text-primary-text'
                        : 'font-medium text-muted-foreground'
                    }`}
                  >
                    {s !== 'ALL' && (
                      <span
                        aria-hidden
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          TONE_DOT[statusTone('company', s)]
                        }`}
                      />
                    )}
                    {t(`plat.card.${s}`)}
                  </span>
                  <span className="mt-1 text-2xl font-bold tabular-nums text-foreground">
                    {n ?? '-'}
                  </span>
                </button>
              );
            })}
          </div>
          {stats && (
            <p className="text-sm text-muted-foreground">
              {t('plat.peopleLine', { n: stats.employees, c: stats.active })}
              {stats.activeUsers30d != null &&
                ` · ${t('plat.activeUsers30d', { n: stats.activeUsers30d })}`}
            </p>
          )}
          {stats?.signupsByWeek && stats.signupsByWeek.length > 0 && (
            <Card>
              <CardContent>
                <h2 className="text-sm font-semibold text-foreground">
                  {t('plat.signupsTitle')}
                </h2>
                <div
                  className="mt-3 flex h-20 items-end gap-1 sm:gap-1.5"
                  aria-hidden
                >
                  {stats.signupsByWeek.map((w) => (
                    <div
                      key={w.weekStart}
                      className="flex flex-1 flex-col items-center justify-end"
                      title={t('plat.signupsWeek', {
                        date: fmt(w.weekStart),
                        n: w.count
                      })}
                    >
                      {w.count > 0 && (
                        <span className="mb-0.5 text-xs tabular-nums text-muted-foreground">
                          {w.count}
                        </span>
                      )}
                      <div
                        className={`w-full rounded-t ${
                          w.count
                            ? 'bg-primary'
                            : 'bg-gray-200 dark:bg-white/10'
                        }`}
                        style={{
                          height: `${Math.max(2, (w.count / maxWeek) * 48)}px`
                        }}
                      />
                    </div>
                  ))}
                </div>
                <div
                  className="mt-1 flex justify-between text-xs text-muted-foreground"
                  aria-hidden
                >
                  <span>{fmt(stats.signupsByWeek[0].weekStart)}</span>
                  <span>{t('plat.thisWeek')}</span>
                </div>
                {/* the same numbers for screen readers */}
                <table className="sr-only">
                  <caption>{t('plat.signupsTitle')}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t('plat.signupsColWeek')}</th>
                      <th scope="col">{t('plat.signupsColCount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.signupsByWeek.map((w) => (
                      <tr key={w.weekStart}>
                        <td>{fmt(w.weekStart)}</td>
                        <td>{w.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}

          <SearchBox
            value={q}
            onChange={setQ}
            placeholder={t('plat.search')}
            label={t('plat.search')}
            className="sm:max-w-sm"
          />

          <ResponsiveList
            rows={visible}
            columns={columns}
            rowKey={(c) => c.id}
            loading={loading && visible.length === 0}
            error={listError}
            onRetry={load}
            empty={emptyText}
            emptyIcon={<Buildings2 size={40} color="currentColor" />}
            pageSize={PAGE_SIZE}
            onOpen={(c) =>
              router.push(`/platform/companies/${encodeURIComponent(c.id)}`)
            }
            openLabel={t('plat.open')}
            actions={[
              {
                label: t('plat.approve'),
                inline: 'solid',
                show: (c) => c.status === 'PENDING' || c.status === 'REJECTED',
                ariaLabel: (c) => `${t('plat.approve')}: ${c.name}`,
                onPress: (c) => approve(c)
              },
              {
                label: t('plat.reject'),
                inline: 'outline',
                danger: true,
                show: (c) => c.status === 'PENDING',
                ariaLabel: (c) => `${t('plat.reject')}: ${c.name}`,
                onPress: (c) => setReasonFor({ company: c, action: 'reject' })
              },
              {
                label: t('plat.suspend'),
                inline: 'outline',
                danger: true,
                show: (c) => c.status === 'ACTIVE' && !c.mine,
                ariaLabel: (c) => `${t('plat.suspend')}: ${c.name}`,
                onPress: (c) => setReasonFor({ company: c, action: 'suspend' })
              },
              {
                label: t('plat.reactivate'),
                inline: 'outline',
                show: (c) => c.status === 'SUSPENDED',
                ariaLabel: (c) => `${t('plat.reactivate')}: ${c.name}`,
                onPress: (c) => reactivate(c)
              },
              {
                label: t('plat.edit'),
                ariaLabel: (c) => `${t('plat.edit')}: ${c.name}`,
                onPress: openEdit
              },
              {
                label: t('plat.resetPassword'),
                show: (c) => c.status === 'ACTIVE',
                onPress: openReset
              },
              {
                label: t('plat.activity'),
                ariaLabel: (c) => `${t('plat.activity')}: ${c.name}`,
                onPress: (c) => setActivityFor(c)
              }
            ]}
          />

          {pages > 1 && (
            <div className="flex justify-center">
              <Pagination
                total={pages}
                page={page}
                onChange={setPage}
                showControls
                aria-label={t('list.pagination')}
              />
            </div>
          )}
        </TabsContent>

        <TabsContent value="activity" className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              {t('plat.recentTitle')}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t('plat.recentHelp')}
            </p>
          </div>
          <PlatformActivityList limit={20} version={version} showCompany />
        </TabsContent>

        <TabsContent value="admins" className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              {t('plat.admins.title')}
            </h2>
            <p className="text-sm text-muted-foreground">
              {t('plat.admins.help')}
            </p>
          </div>
          <PlatformAdmins
            companies={companies}
            onChange={() => setVersion((v) => v + 1)}
          />
        </TabsContent>
      </Tabs>

      {/* Edit company */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent size="md">
          <form
            noValidate
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editing || !form.name.trim()) return;
              if (
                await act(
                  () => updateCompany(editing.id, form),
                  t('plat.updated')
                )
              )
                setEditing(null);
            }}
          >
            <DialogHeader>
              <DialogTitle className="break-words">
                {t('plat.editTitle', { name: editing?.name || '' })}
              </DialogTitle>
            </DialogHeader>
            <DialogBody className="space-y-4 pb-4">
              <FormField label={t('plat.name')} required>
                <Input
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
              </FormField>
              <FormField label={t('plat.code')} help={t('plat.codeHelp')}>
                <Input
                  value={form.code}
                  className="font-mono"
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      code: e.target.value.toUpperCase()
                    }))
                  }
                />
              </FormField>
              <div className="space-y-4 sm:grid sm:grid-cols-2 sm:gap-4 sm:space-y-0">
                <FormField label={t('plat.email')}>
                  <Input
                    type="email"
                    value={form.contactEmail}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, contactEmail: e.target.value }))
                    }
                  />
                </FormField>
                <FormField label={t('plat.phone')}>
                  <Input
                    type="tel"
                    value={form.contactPhone}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, contactPhone: e.target.value }))
                    }
                  />
                </FormField>
              </div>
              <FormField label={t('plat.address')}>
                <Input
                  value={form.address}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, address: e.target.value }))
                  }
                />
              </FormField>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditing(null)}
              >
                {t('plat.cancel')}
              </Button>
              <Button type="submit" loading={busy} disabled={!form.name.trim()}>
                {t('plat.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reject / suspend with a reason */}
      <ReasonDialog
        open={!!reasonFor}
        title={t(
          reasonFor?.action === 'reject'
            ? 'plat.rejectTitle'
            : 'plat.suspendTitle',
          { name: reasonFor?.company.name || '' }
        )}
        help={
          reasonFor?.action === 'reject'
            ? t('plat.rejectHelp')
            : t('plat.suspendHelp')
        }
        confirmLabel={
          reasonFor?.action === 'reject' ? t('plat.reject') : t('plat.suspend')
        }
        danger
        busy={busy}
        onClose={() => setReasonFor(null)}
        onConfirm={(reason) => {
          if (!reasonFor) return false;
          const { company, action } = reasonFor;
          return act(
            () =>
              action === 'reject'
                ? rejectCompany(company.id, reason)
                : suspendCompany(company.id, reason),
            t(action === 'reject' ? 'plat.rejected' : 'plat.suspended', {
              name: company.name
            })
          );
        }}
      />

      {/* Reset an HR admin's password: choose who, and why */}
      <ReasonDialog
        open={!!resetFor}
        title={t('plat.resetTitle')}
        help={t('plat.resetHelp')}
        confirmLabel={t('plat.resetSend')}
        busy={busy}
        confirmDisabled={!resetUser}
        onClose={() => setResetFor(null)}
        onConfirm={(reason) => {
          if (!resetFor || !resetUser) return false;
          const who =
            resetAdmins.find((a) => a.userId === resetUser)?.fullName ||
            resetUser;
          return act(
            () => resetCompanyUserPassword(resetFor.id, resetUser, reason),
            t('plat.resetDone', { name: who })
          );
        }}
      >
        {resetAdmins.length === 0 ? (
          <p className="rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-text">
            {t('plat.resetNone')}
          </p>
        ) : (
          <Fieldset legend={t('plat.resetWho')}>
            <div className="space-y-2">
              {resetAdmins.map((a) => {
                const on = resetUser === a.userId;
                return (
                  <label
                    key={a.userId}
                    className={`flex min-h-10 items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring ${
                      !a.email
                        ? 'cursor-not-allowed border-border opacity-60'
                        : on
                        ? 'cursor-pointer border-primary bg-primary-soft'
                        : 'cursor-pointer border-input hover:bg-gray-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <input
                      type="radio"
                      name="reset-who"
                      value={a.userId}
                      checked={on}
                      disabled={!a.email}
                      onChange={() => setResetUser(a.userId)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                    />
                    <span className="min-w-0">
                      <span className="font-medium text-foreground">
                        {a.fullName || a.userId}
                      </span>{' '}
                      <span className="font-mono text-xs text-muted-foreground">
                        {a.userId}
                      </span>
                      <span className="block break-all text-xs text-muted-foreground">
                        {a.email || t('plat.resetNoEmail')}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </Fieldset>
        )}
      </ReasonDialog>

      {/* One company's activity */}
      <Dialog
        open={!!activityFor}
        onOpenChange={(o) => !o && setActivityFor(null)}
      >
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle className="break-words">
              {t('plat.activityTitle', { name: activityFor?.name || '' })}
            </DialogTitle>
          </DialogHeader>
          <DialogBody className="pb-4">
            {activityFor && (
              <PlatformActivityList
                orgId={activityFor.id}
                limit={200}
                version={version}
              />
            )}
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setActivityFor(null)}>
              {t('plat.close')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
