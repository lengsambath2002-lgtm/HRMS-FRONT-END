'use client';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Button,
  Card,
  CardBody,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Progress,
  Select,
  SelectItem,
  Textarea
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import {
  ArrowLeft2,
  Buildings2,
  DocumentDownload,
  Hierarchy,
  People
} from 'iconsax-react';
import { confirmAction } from '@/components/ui/confirm';
import PageHeader, { StatusPill } from '@/components/management/PageHeader';
import PlatformActivityList from '@/features/platform/components/PlatformActivityList';
import { ListSkeleton } from '@/components/ui/skeletons';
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
  // close dialog
  const [closeOpen, setCloseOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonTried, setReasonTried] = useState(false);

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

  const back = (
    <Link
      href="/platform/companies"
      className="mb-3 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800 dark:hover:text-gray-200"
    >
      <ArrowLeft2 size="16" color="currentColor" />
      {t('plat.detail.back')}
    </Link>
  );

  if (error) {
    return (
      <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
        {back}
        <p className="py-16 text-center text-gray-500">{error}</p>
      </div>
    );
  }
  if (!company) {
    return (
      <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
        {back}
        <ListSkeleton rows={8} columns={1} />
      </div>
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
          className={`flex items-center justify-between gap-3 border-b py-2 text-sm last:border-b-0 dark:border-white/10 ${
            u.active ? '' : 'opacity-50'
          }`}
          style={{ paddingLeft: depth * 20 }}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {depth > 0 && <span className="text-gray-300">└</span>}
              <span className="font-medium">{u.name}</span>
              {u.type && (
                <Chip size="sm" variant="flat">
                  {t(`org.type.${u.type}`)}
                </Chip>
              )}
              {!u.active && (
                <Chip size="sm" variant="flat" color="default">
                  {t('plat.detail.inactive')}
                </Chip>
              )}
            </div>
            <div className="text-xs text-gray-500">
              {u.headName
                ? t('plat.detail.head', { name: u.headName })
                : t('plat.detail.noHead')}
            </div>
          </div>
          <span
            className="flex shrink-0 items-center gap-1 text-xs text-gray-500"
            title={t('plat.detail.headcount')}
          >
            <People size="14" color="currentColor" />
            {u.headcount}
          </span>
        </li>
        {renderUnits(u.id, depth + 1)}
      </React.Fragment>
    ));

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      {back}
      <PageHeader
        icon={<Buildings2 size="24" variant="Bold" color="#596AF4" />}
        title={company.name}
        subtitle={t('plat.detail.subtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!company.dataDeletedAt && (
              <Button
                size="sm"
                variant="flat"
                isDisabled={busy}
                startContent={
                  <DocumentDownload size="16" color="currentColor" />
                }
                onPress={() =>
                  act(
                    () => exportCompany(company.id),
                    t('plat.closing.exported')
                  )
                }
              >
                {t('plat.closing.export')}
              </Button>
            )}
            {company.status === 'CLOSED' && !company.dataDeletedAt && (
              <Button
                size="sm"
                color="primary"
                variant="flat"
                isDisabled={busy}
                onPress={async () =>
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
                  size="sm"
                  color="danger"
                  variant="flat"
                  isDisabled={busy}
                  onPress={() => {
                    setReason('');
                    setReasonTried(false);
                    setCloseOpen(true);
                  }}
                >
                  {t('plat.closing.action')}
                </Button>
              )}
            {company.mine && (
              <Chip size="sm" variant="flat" color="primary">
                {t('plat.yours')}
              </Chip>
            )}
            <StatusPill kind="company" status={company.status} />
          </div>
        }
      />
      {company.reason && (
        <p className="-mt-2 mb-4 text-sm text-gray-500">
          {t('plat.reasonLabel', { reason: company.reason })}
        </p>
      )}
      {company.status === 'CLOSED' && (
        <p className="mb-4 rounded-xl bg-gray-100 px-4 py-3 text-sm text-gray-700 dark:bg-white/10 dark:text-gray-200">
          {company.dataDeletedAt
            ? t('plat.closing.deleted', { date: day(company.dataDeletedAt) })
            : t('plat.closing.notice', {
                date: day(company.closedAt),
                after: day(company.deleteAfter)
              })}
        </p>
      )}

      <Card className="mb-5 rounded-2xl shadow-sm">
        <CardBody className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-gray-500">{t('plat.plan.title')}</p>
            <p className="mt-0.5 text-lg font-semibold">
              {company.plan
                ? t(`plat.plan.name.${company.plan}`)
                : t('plat.plan.none')}
            </p>
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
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
              <Progress
                aria-label={t('plat.plan.limit')}
                size="sm"
                className="mt-2 max-w-md"
                color={
                  company.activeEmployeeCount >= company.employeeLimit
                    ? 'danger'
                    : company.activeEmployeeCount >= company.employeeLimit * 0.9
                    ? 'warning'
                    : 'primary'
                }
                value={Math.min(
                  100,
                  (company.activeEmployeeCount / company.employeeLimit) * 100
                )}
              />
            )}
          </div>
          {!company.dataDeletedAt && (
            <Button
              size="sm"
              variant="flat"
              color="primary"
              className="self-start sm:self-center"
              onPress={openPlan}
            >
              {t('plat.plan.edit')}
            </Button>
          )}
        </CardBody>
      </Card>

      <div className="mb-5 grid grid-cols-3 gap-3">
        {figures.map(([label, n]) => (
          <Card key={label} className="rounded-2xl shadow-sm">
            <CardBody className="p-4">
              <p className="text-xs text-gray-500">{label}</p>
              <p className="mt-1 text-2xl font-bold">{n}</p>
            </CardBody>
          </Card>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="rounded-2xl shadow-sm">
          <CardBody className="p-5">
            <h2 className="mb-3 font-semibold">{t('plat.detail.details')}</h2>
            <dl className="grid grid-cols-[auto,1fr] gap-x-4 gap-y-2 text-sm">
              {facts.map(([k, v]) => (
                <React.Fragment key={k}>
                  <dt className="text-gray-500">{k}</dt>
                  <dd className="min-w-0 break-words">{v}</dd>
                </React.Fragment>
              ))}
            </dl>

            <h2 className="mb-2 mt-6 font-semibold">
              {t('plat.detail.hrAdmins')}
            </h2>
            {(company.admins || []).length === 0 ? (
              <p className="text-sm text-gray-500">
                {t('plat.detail.noAdmins')}
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {(company.admins || []).map((a) => (
                  <li key={a.userId} className="flex justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium">
                        {a.fullName || a.userId}
                      </div>
                      <div className="truncate text-xs text-gray-500">
                        {[a.userId, a.email].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    {!a.active && (
                      <Chip size="sm" variant="flat">
                        {t('plat.detail.inactive')}
                      </Chip>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        <Card className="rounded-2xl shadow-sm">
          <CardBody className="p-5">
            <h2 className="mb-1 flex items-center gap-2 font-semibold">
              <Hierarchy size="18" color="#596AF4" />
              {t('plat.detail.org')}
            </h2>
            <p className="mb-3 text-xs text-gray-500">
              {t('plat.detail.orgHelp')}
            </p>
            {company.units.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">
                {t('plat.detail.noUnits')}
              </p>
            ) : (
              <ul aria-label={t('plat.detail.org')}>{renderUnits(null, 0)}</ul>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="mt-8">
        <h2 className="mb-3 text-lg font-semibold">
          {t('plat.detail.history')}
        </h2>
        <PlatformActivityList key={version} orgId={company.id} limit={50} />
      </div>

      {/* Change plan */}
      <Modal isOpen={planOpen} onOpenChange={setPlanOpen} placement="center">
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>{t('plat.plan.edit')}</ModalHeader>
              <ModalBody>
                <Select
                  label={t('plat.plan.title')}
                  selectedKeys={[plan]}
                  disallowEmptySelection
                  onSelectionChange={(k) => setPlan(Array.from(k)[0] as Plan)}
                >
                  {PLANS.map((p) => (
                    <SelectItem key={p}>{t(`plat.plan.name.${p}`)}</SelectItem>
                  ))}
                </Select>
                <Input
                  type="number"
                  min={1}
                  label={t('plat.plan.limit')}
                  description={t('plat.plan.limitHelp')}
                  value={limit}
                  onValueChange={setLimit}
                />
                {plan === 'TRIAL' && (
                  <Input
                    type="date"
                    isRequired
                    label={t('plat.plan.trialEnds')}
                    value={trialEnd}
                    onValueChange={setTrialEnd}
                  />
                )}
                <Textarea
                  label={t('plat.plan.note')}
                  value={note}
                  maxLength={1000}
                  onValueChange={setNote}
                />
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose}>
                  {t('plat.cancel')}
                </Button>
                <Button
                  color="primary"
                  isLoading={busy}
                  onPress={async () => {
                    const ok = await act(
                      () =>
                        updateCompanyPlan(company.id, {
                          plan,
                          employeeLimit: limit.trim() ? Number(limit) : null,
                          trialEndsAt: plan === 'TRIAL' ? trialEnd : null,
                          reason: note.trim() || undefined
                        }),
                      t('plat.plan.saved')
                    );
                    if (ok) setPlanOpen(false);
                  }}
                >
                  {t('plat.plan.save')}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* Close company, with a reason */}
      <Modal isOpen={closeOpen} onOpenChange={setCloseOpen} placement="center">
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>
                {t('plat.closing.title', { name: company.name })}
              </ModalHeader>
              <ModalBody>
                <p className="text-sm text-gray-600 dark:text-gray-300">
                  {t('plat.closing.help')}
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
                  onValueChange={setReason}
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
                    if (!reason.trim()) return setReasonTried(true);
                    const ok = await act(
                      () => closeCompany(company.id, reason.trim()),
                      t('plat.closing.done', { name: company.name })
                    );
                    if (ok) setCloseOpen(false);
                  }}
                >
                  {t('plat.closing.action')}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}
