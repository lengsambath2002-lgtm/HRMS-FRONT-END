'use client';
import React, { useEffect } from 'react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { usePageTitle } from '@/hooks/usePageTitle';
import { usePhone } from '@/lib/device';

/** Title row used by the management pages (employees, roles, companies). */
export default function PageHeader({
  icon,
  title,
  subtitle,
  actions
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  // The phone top bar shows the page title, so the page itself does not repeat it there.
  const setTitle = usePageTitle((s) => s.setTitle);
  useEffect(() => {
    setTitle(title);
    return () => setTitle(null);
  }, [title, setTitle]);
  const phone = usePhone();

  if (phone) {
    if (!subtitle && !actions) return null;
    return (
      <div className="mb-4 flex flex-col gap-3">
        {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
        {actions && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            {actions}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#E5F2FF]">
          {icon}
        </div>
        <div>
          <h1 className="text-xl font-bold text-gray-800 dark:text-white">
            {title}
          </h1>
          {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const LOGIN_STATUS: Record<string, { label: string; className: string }> = {
  ACTIVE: { label: 'Active', className: 'bg-green-50 text-green-700' },
  MUST_CHANGE_PASSWORD: {
    label: 'Temporary password',
    className: 'bg-amber-50 text-amber-700'
  },
  NO_PASSWORD: { label: 'No password', className: 'bg-gray-100 text-gray-600' },
  NO_LOGIN: { label: 'No login', className: 'bg-gray-100 text-gray-600' },
  PENDING: { label: 'Waiting approval', className: 'bg-blue-50 text-blue-700' },
  LOCKED: { label: 'Locked', className: 'bg-red-50 text-red-700' },
  DISABLED: { label: 'Disabled', className: 'bg-gray-100 text-gray-500' }
};

const COMPANY_STATUS: Record<string, { label: string; className: string }> = {
  ACTIVE: { label: 'Active', className: 'bg-green-50 text-green-700' },
  PENDING: { label: 'Pending', className: 'bg-amber-50 text-amber-700' },
  SUSPENDED: { label: 'Suspended', className: 'bg-red-50 text-red-700' },
  REJECTED: { label: 'Rejected', className: 'bg-gray-100 text-gray-500' },
  CLOSED: { label: 'Closed', className: 'bg-gray-200 text-gray-700' }
};

/** Small coloured status pill. */
export function StatusPill({
  status,
  kind = 'login'
}: {
  status: string;
  kind?: 'login' | 'company';
}) {
  const { t } = useI18n();
  const map = kind === 'company' ? COMPANY_STATUS : LOGIN_STATUS;
  const s = map[status] || {
    label: status,
    className: 'bg-gray-100 text-gray-600'
  };
  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${s.className}`}
    >
      {kind === 'login' && LOGIN_STATUS[status]
        ? t(`emp.loginStatus.${status}`)
        : kind === 'company' && COMPANY_STATUS[status]
        ? t(`plat.status.${status}`)
        : s.label}
    </span>
  );
}
