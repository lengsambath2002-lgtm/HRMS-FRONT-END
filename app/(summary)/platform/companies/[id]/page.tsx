'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Card, CardBody, Chip } from '@nextui-org/react';
import { ArrowLeft2, Buildings2, Hierarchy, People } from 'iconsax-react';
import PageHeader, { StatusPill } from '@/components/management/PageHeader';
import PlatformActivityList from '@/features/platform/components/PlatformActivityList';
import { ListSkeleton } from '@/components/ui/skeletons';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate, formatDateTime } from '@/lib/i18n/tableKm';
import {
  CompanyDetail,
  CompanyUnit,
  errorMessage,
  getCompany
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

  useEffect(() => {
    let live = true;
    setCompany(null);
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
  }, [id, t]);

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
          <div className="flex items-center gap-2">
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
        <PlatformActivityList orgId={company.id} limit={50} />
      </div>
    </div>
  );
}
