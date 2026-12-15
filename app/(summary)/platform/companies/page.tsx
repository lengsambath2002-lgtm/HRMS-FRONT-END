'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  CardBody,
  Chip,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Input,
  Modal,
  ModalBody,
  Pagination,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Radio,
  RadioGroup,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Tabs,
  Textarea
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import Link from 'next/link';
import { Buildings2, More, SearchNormal1 } from 'iconsax-react';
import PageHeader, { StatusPill } from '@/components/management/PageHeader';
import PlatformAdmins from '@/features/platform/components/PlatformAdmins';
import PlatformActivityList from '@/features/platform/components/PlatformActivityList';
import { ListSkeleton } from '@/components/ui/skeletons';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';
import { usePhone } from '@/lib/device';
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
const CARD_COLOR: Record<Status, string> = {
  PENDING: 'text-amber-600',
  ACTIVE: 'text-green-600',
  SUSPENDED: 'text-red-600',
  REJECTED: 'text-gray-500',
  CLOSED: 'text-gray-700'
};

/** Company management for platform admins: review sign-ups, edit, suspend, reset an HR admin's password. */
export default function CompaniesPage() {
  const { t, lang } = useI18n();
  const phone = usePhone();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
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
  const [reason, setReason] = useState('');
  const [reasonTried, setReasonTried] = useState(false);
  const [resetFor, setResetFor] = useState<Company | null>(null);
  const [resetUser, setResetUser] = useState('');
  const [resetReason, setResetReason] = useState('');
  const [resetTried, setResetTried] = useState(false);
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
    } catch (e: any) {
      if (e?.response?.status === 403) setForbidden(true);
      else toast.error(errorMessage(e, t('plat.loadFailed')));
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
    setResetReason('');
    setResetTried(false);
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
      <div className="flex h-full items-center justify-center text-gray-500">
        {t('plat.onlyPlatform')}
      </div>
    );
  }

  /** The status action, then everything else in a menu. */
  const actions = (c: Company) => (
    <div className="flex items-center justify-end gap-1">
      {(c.status === 'PENDING' || c.status === 'REJECTED') && (
        <Button
          size="sm"
          color="success"
          variant="flat"
          isDisabled={busy}
          onPress={() => approve(c)}
        >
          {t('plat.approve')}
        </Button>
      )}
      {c.status === 'PENDING' && (
        <Button
          size="sm"
          color="danger"
          variant="light"
          isDisabled={busy}
          onPress={() => {
            setReason('');
            setReasonTried(false);
            setReasonFor({ company: c, action: 'reject' });
          }}
        >
          {t('plat.reject')}
        </Button>
      )}
      {c.status === 'ACTIVE' && !c.mine && (
        <Button
          size="sm"
          color="danger"
          variant="light"
          isDisabled={busy}
          onPress={() => {
            setReason('');
            setReasonTried(false);
            setReasonFor({ company: c, action: 'suspend' });
          }}
        >
          {t('plat.suspend')}
        </Button>
      )}
      {c.status === 'SUSPENDED' && (
        <Button
          size="sm"
          color="primary"
          variant="flat"
          isDisabled={busy}
          onPress={() => reactivate(c)}
        >
          {t('plat.reactivate')}
        </Button>
      )}
      <Dropdown placement="bottom-end">
        <DropdownTrigger>
          <Button
            isIconOnly
            size="sm"
            variant="light"
            aria-label={t('plat.more')}
          >
            <More size="18" color="#6B7280" />
          </Button>
        </DropdownTrigger>
        <DropdownMenu
          aria-label={t('plat.more')}
          disabledKeys={c.status === 'ACTIVE' ? [] : ['reset']}
          onAction={(key) => {
            if (key === 'edit') openEdit(c);
            if (key === 'reset') openReset(c);
            if (key === 'activity') setActivityFor(c);
          }}
        >
          <DropdownItem
            key="open"
            href={`/platform/companies/${encodeURIComponent(c.id)}`}
          >
            {t('plat.open')}
          </DropdownItem>
          <DropdownItem key="edit">{t('plat.edit')}</DropdownItem>
          <DropdownItem key="reset">{t('plat.resetPassword')}</DropdownItem>
          <DropdownItem key="activity">{t('plat.activity')}</DropdownItem>
        </DropdownMenu>
      </Dropdown>
    </div>
  );

  const nameCell = (c: Company) => (
    <>
      <div className="flex flex-wrap items-center gap-1.5 font-medium">
        <Link
          href={`/platform/companies/${encodeURIComponent(c.id)}`}
          className="text-indigo-600 hover:underline dark:text-indigo-400"
        >
          {c.name}
        </Link>
        {c.mine && (
          <Chip size="sm" variant="flat" color="primary">
            {t('plat.yours')}
          </Chip>
        )}
      </div>
      <div className="text-xs text-gray-500">
        {[c.contactPhone, c.address].filter(Boolean).join(' · ') || c.id}
      </div>
    </>
  );

  const statusCell = (c: Company) => (
    <>
      <StatusPill kind="company" status={c.status} />
      {c.reason && (
        <div
          className="mt-1 max-w-[220px] truncate text-xs text-gray-500"
          title={c.reason}
        >
          {c.reason}
        </div>
      )}
    </>
  );

  const emptyText =
    tab === 'PENDING' ? t('plat.emptyPending') : t('plat.empty');
  const resetAdmins = (resetFor?.admins || []).filter((a) => a.active);

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      <PageHeader
        icon={<Buildings2 size="24" variant="Bold" color="#596AF4" />}
        title={t('plat.title')}
        subtitle={t('plat.subtitle')}
      />

      <div className="mb-2 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {STATUSES.map((s) => (
          <Card
            key={s}
            isPressable
            onPress={() => changeTab(s)}
            className={`rounded-2xl shadow-sm ${
              tab === s ? 'ring-2 ring-indigo-200' : ''
            }`}
          >
            <CardBody className="p-4">
              <p className="text-xs text-gray-500">{t(`plat.card.${s}`)}</p>
              <p className={`mt-1 text-2xl font-bold ${CARD_COLOR[s]}`}>
                {stats ? stats[s.toLowerCase() as Lowercase<Status>] ?? 0 : '-'}
              </p>
            </CardBody>
          </Card>
        ))}
      </div>
      {stats && (
        <p className="mb-4 text-xs text-gray-500">
          {t('plat.peopleLine', { n: stats.employees, c: stats.active })}
          {stats.activeUsers30d != null &&
            ` · ${t('plat.activeUsers30d', { n: stats.activeUsers30d })}`}
        </p>
      )}
      {stats?.signupsByWeek && stats.signupsByWeek.length > 0 && (
        <Card className="mb-5 rounded-2xl shadow-sm">
          <CardBody className="p-4">
            <p className="text-xs text-gray-500">{t('plat.signupsTitle')}</p>
            <div
              className="mt-3 flex h-16 items-end gap-1.5"
              role="img"
              aria-label={t('plat.signupsTitle')}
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
                    <span className="mb-0.5 text-[10px] text-gray-500">
                      {w.count}
                    </span>
                  )}
                  <div
                    className="w-full rounded-t bg-indigo-400"
                    style={{
                      height: `${Math.max(2, (w.count / maxWeek) * 44)}px`,
                      opacity: w.count ? 1 : 0.25
                    }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-gray-400">
              <span>{fmt(stats.signupsByWeek[0].weekStart)}</span>
              <span>{t('plat.thisWeek')}</span>
            </div>
          </CardBody>
        </Card>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          selectedKey={tab}
          onSelectionChange={(k) => changeTab(String(k))}
          variant="underlined"
          color="primary"
          classNames={{ tabList: 'flex-wrap gap-x-2', tab: 'w-auto' }}
        >
          {[...STATUSES, 'ALL'].map((s) => (
            <Tab key={s} title={t(`plat.tab.${s}`)} />
          ))}
        </Tabs>
        <Input
          className="sm:max-w-xs"
          size="sm"
          aria-label={t('plat.search')}
          placeholder={t('plat.search')}
          startContent={<SearchNormal1 size="16" color="#9CA3AF" />}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {loading && visible.length === 0 ? (
        <ListSkeleton rows={6} columns={phone ? 1 : 7} className="mt-3" />
      ) : phone ? (
        <div className="mt-3 space-y-3" aria-label={t('plat.title')}>
          {visible.length === 0 && (
            <p className="py-10 text-center text-sm text-gray-500">
              {emptyText}
            </p>
          )}
          {visible.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-gray-200 bg-white p-4 dark:border-white/10 dark:bg-white/[0.03]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">{nameCell(c)}</div>
                <StatusPill kind="company" status={c.status} />
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                <dt className="text-gray-500">{t('plat.col.code')}</dt>
                <dd className="font-mono">{c.code}</dd>
                <dt className="text-gray-500">{t('plat.col.admin')}</dt>
                <dd className="truncate">{c.adminName || '-'}</dd>
                <dt className="text-gray-500">{t('plat.col.employees')}</dt>
                <dd>{c.employeeCount}</dd>
                <dt className="text-gray-500">{t('plat.col.registered')}</dt>
                <dd>{fmt(c.createdAt)}</dd>
              </dl>
              {c.reason && (
                <p className="mt-2 text-xs text-gray-500">
                  {t('plat.reasonLabel', { reason: c.reason })}
                </p>
              )}
              <div className="mt-3 border-t pt-2 dark:border-white/10">
                {actions(c)}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Table
          aria-label={t('plat.title')}
          removeWrapper
          isStriped
          className="mt-3"
        >
          <TableHeader>
            <TableColumn>{t('plat.col.company')}</TableColumn>
            <TableColumn>{t('plat.col.code')}</TableColumn>
            <TableColumn>{t('plat.col.admin')}</TableColumn>
            <TableColumn>{t('plat.col.employees')}</TableColumn>
            <TableColumn>{t('plat.col.registered')}</TableColumn>
            <TableColumn>{t('plat.col.status')}</TableColumn>
            <TableColumn align="end"> </TableColumn>
          </TableHeader>
          <TableBody
            isLoading={loading}
            emptyContent={loading ? ' ' : emptyText}
          >
            {visible.map((c) => (
              <TableRow key={c.id}>
                <TableCell>{nameCell(c)}</TableCell>
                <TableCell className="font-mono text-xs">{c.code}</TableCell>
                <TableCell>
                  <div>{c.adminName || '-'}</div>
                  <div className="text-xs text-gray-500">
                    {c.adminEmail || c.contactEmail}
                  </div>
                </TableCell>
                <TableCell>{c.employeeCount}</TableCell>
                <TableCell className="whitespace-nowrap">
                  {fmt(c.createdAt)}
                </TableCell>
                <TableCell>{statusCell(c)}</TableCell>
                <TableCell>{actions(c)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {pages > 1 && (
        <div className="mt-4 flex justify-center">
          <Pagination
            total={pages}
            page={page}
            onChange={setPage}
            size="sm"
            showControls
          />
        </div>
      )}

      <div className="mt-10">
        <h2 className="text-lg font-semibold">{t('plat.recentTitle')}</h2>
        <p className="mb-3 text-sm text-gray-500">{t('plat.recentHelp')}</p>
        <PlatformActivityList limit={20} version={version} showCompany />
      </div>

      <div className="mt-10">
        <h2 className="text-lg font-semibold">{t('plat.admins.title')}</h2>
        <p className="mb-3 text-sm text-gray-500">{t('plat.admins.help')}</p>
        <PlatformAdmins
          companies={companies}
          onChange={() => setVersion((v) => v + 1)}
        />
      </div>

      {/* Edit company */}
      <Modal
        isOpen={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        size="lg"
        placement="center"
        scrollBehavior="inside"
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>
                {t('plat.editTitle', { name: editing?.name || '' })}
              </ModalHeader>
              <ModalBody>
                <Input
                  isRequired
                  label={t('plat.name')}
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
                <Input
                  label={t('plat.code')}
                  description={t('plat.codeHelp')}
                  value={form.code}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      code: e.target.value.toUpperCase()
                    }))
                  }
                />
                <Input
                  type="email"
                  label={t('plat.email')}
                  value={form.contactEmail}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, contactEmail: e.target.value }))
                  }
                />
                <Input
                  type="tel"
                  label={t('plat.phone')}
                  value={form.contactPhone}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, contactPhone: e.target.value }))
                  }
                />
                <Input
                  label={t('plat.address')}
                  value={form.address}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, address: e.target.value }))
                  }
                />
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose}>
                  {t('plat.cancel')}
                </Button>
                <Button
                  color="primary"
                  isLoading={busy}
                  isDisabled={!form.name.trim()}
                  onPress={async () => {
                    if (
                      editing &&
                      (await act(
                        () => updateCompany(editing.id, form),
                        t('plat.updated')
                      ))
                    )
                      setEditing(null);
                  }}
                >
                  {t('plat.save')}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* Reject / suspend with a reason */}
      <Modal
        isOpen={!!reasonFor}
        onOpenChange={(o) => !o && setReasonFor(null)}
        placement="center"
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>
                {t(
                  reasonFor?.action === 'reject'
                    ? 'plat.rejectTitle'
                    : 'plat.suspendTitle',
                  { name: reasonFor?.company.name || '' }
                )}
              </ModalHeader>
              <ModalBody>
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  {reasonFor?.action === 'reject'
                    ? t('plat.rejectHelp')
                    : t('plat.suspendHelp')}
                </p>
                <Textarea
                  isRequired
                  label={t('plat.reason')}
                  description={t('plat.reasonHelp')}
                  value={reason}
                  maxLength={1000}
                  validationBehavior="aria"
                  isInvalid={reasonTried && !reason.trim()}
                  errorMessage={t('plat.reasonNeeded')}
                  onChange={(e) => setReason(e.target.value)}
                />
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose}>
                  {t('plat.cancel')}
                </Button>
                <Button
                  color="danger"
                  isLoading={busy}
                  onPress={async () => {
                    if (!reasonFor) return;
                    if (!reason.trim()) return setReasonTried(true);
                    const { company, action } = reasonFor;
                    const ok = await act(
                      () =>
                        action === 'reject'
                          ? rejectCompany(company.id, reason.trim())
                          : suspendCompany(company.id, reason.trim()),
                      t(
                        action === 'reject'
                          ? 'plat.rejected'
                          : 'plat.suspended',
                        { name: company.name }
                      )
                    );
                    if (ok) setReasonFor(null);
                  }}
                >
                  {reasonFor?.action === 'reject'
                    ? t('plat.reject')
                    : t('plat.suspend')}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* Reset an HR admin's password: choose who, and why */}
      <Modal
        isOpen={!!resetFor}
        onOpenChange={(o) => !o && setResetFor(null)}
        placement="center"
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>{t('plat.resetTitle')}</ModalHeader>
              <ModalBody>
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  {t('plat.resetHelp')}
                </p>
                {resetAdmins.length === 0 ? (
                  <p className="text-sm text-gray-500">{t('plat.resetNone')}</p>
                ) : (
                  <RadioGroup
                    label={t('plat.resetWho')}
                    value={resetUser}
                    onValueChange={setResetUser}
                  >
                    {resetAdmins.map((a) => (
                      <Radio
                        key={a.userId}
                        value={a.userId}
                        isDisabled={!a.email}
                        description={a.email || t('plat.resetNoEmail')}
                      >
                        {a.fullName || a.userId}{' '}
                        <span className="font-mono text-xs text-gray-500">
                          {a.userId}
                        </span>
                      </Radio>
                    ))}
                  </RadioGroup>
                )}
                <Textarea
                  isRequired
                  label={t('plat.reason')}
                  description={t('plat.reasonHelp')}
                  value={resetReason}
                  maxLength={1000}
                  validationBehavior="aria"
                  isInvalid={resetTried && !resetReason.trim()}
                  errorMessage={t('plat.reasonNeeded')}
                  onChange={(e) => setResetReason(e.target.value)}
                />
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose}>
                  {t('plat.cancel')}
                </Button>
                <Button
                  color="primary"
                  isLoading={busy}
                  isDisabled={!resetUser}
                  onPress={async () => {
                    if (!resetFor || !resetUser) return;
                    if (!resetReason.trim()) return setResetTried(true);
                    const who =
                      resetAdmins.find((a) => a.userId === resetUser)
                        ?.fullName || resetUser;
                    const ok = await act(
                      () =>
                        resetCompanyUserPassword(
                          resetFor.id,
                          resetUser,
                          resetReason.trim()
                        ),
                      t('plat.resetDone', { name: who })
                    );
                    if (ok) setResetFor(null);
                  }}
                >
                  {t('plat.resetSend')}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* One company's activity */}
      <Modal
        isOpen={!!activityFor}
        onOpenChange={(o) => !o && setActivityFor(null)}
        size="2xl"
        placement="center"
        scrollBehavior="inside"
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>
                {t('plat.activityTitle', { name: activityFor?.name || '' })}
              </ModalHeader>
              <ModalBody>
                {activityFor && (
                  <PlatformActivityList
                    orgId={activityFor.id}
                    limit={200}
                    version={version}
                  />
                )}
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose}>
                  {t('plat.close')}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}
