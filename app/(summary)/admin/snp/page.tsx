'use client';
import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { PanelSkeleton } from '@/components/ui/skeletons';
import {
  ArrowRight2,
  Book1,
  Briefcase,
  Building4,
  DocumentText,
  Hierarchy2,
  Key,
  Setting4,
  ShieldTick,
  TimerPause,
  WatchStatus
} from 'iconsax-react';
import OrgSetup from '@/features/org/components/OrgSetup';
import PoliciesManager from '@/features/policies/components/PoliciesManager';
import { LeaveOperations } from '@/features/operations/components/LeaveOperations';
import { OvertimeOperations } from '@/features/operations/components/OvertimeOperations';
import { AttendanceOperations } from '@/features/operations/components/AttendanceOperations';
import PageHeader from '@/components/management/PageHeader';
import CompanyBranding from '@/features/settings/components/CompanyBranding';
import CompanyInfo from '@/features/settings/components/CompanyInfo';
import CompanyPolicies from '@/features/policies/components/CompanyPolicies';
import RolesSettings from '@/features/settings/components/RolesSettings';
import RequestFormsManager from '@/features/requests/components/forms/RequestFormsManager';
import { useMyAccess } from '@/hooks/useNavAccess';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/**
 * The one place for the company's setup and HR operations. Company: profile, sign-in, roles. Operations:
 * leave, overtime and attendance, each with its own tabs (kept in ?sub=). A tab shows when the role has any
 * of its permissions; HR admins see them all.
 */
const TABS = [
  {
    key: 'company',
    group: 'company',
    icon: Building4,
    permissions: ['settings.manage'],
    color: '#4F46E5'
  },
  {
    key: 'work',
    group: 'company',
    icon: Key,
    permissions: ['settings.manage'],
    color: '#0891B2'
  },
  {
    key: 'org',
    group: 'company',
    icon: Hierarchy2,
    permissions: [
      'departments.manage',
      'employees.manage',
      'jobs.manage',
      'workflows.manage'
    ],
    color: '#7C3AED'
  },
  {
    key: 'policies',
    group: 'company',
    icon: Book1,
    permissions: ['policies.manage'],
    color: '#DB2777'
  },
  {
    key: 'forms',
    group: 'company',
    icon: DocumentText,
    permissions: ['settings.manage'],
    color: '#0D9488'
  },
  {
    key: 'roles',
    group: 'company',
    icon: ShieldTick,
    permissions: ['roles.manage'],
    color: '#D97706'
  },
  {
    key: 'leave',
    group: 'ops',
    icon: Briefcase,
    permissions: ['leave.policy'],
    color: '#059669'
  },
  {
    key: 'overtime',
    group: 'ops',
    icon: TimerPause,
    permissions: ['overtime.policy'],
    color: '#EA580C'
  },
  {
    key: 'attendance',
    group: 'ops',
    icon: WatchStatus,
    permissions: ['attendance.policy', 'settings.manage'],
    color: '#0EA5E9'
  }
] as const;
const GROUPS = ['company', 'ops'] as const;

type TabKey = (typeof TABS)[number]['key'];

/** Pages that look like settings but are part of daily work; linked from the tab they belong to. */
const RELATED: Partial<Record<TabKey, { href: string; label: string }[]>> = {
  org: [
    { href: '/admin/organization?tab=chart', label: 'org.tab.chart' },
    { href: '/admin/employees', label: 'nav.employees' }
  ],
  work: [{ href: '/admin/ums', label: 'nav.ums' }],
  roles: [
    { href: '/admin/ums', label: 'nav.ums' },
    { href: '/admin/employees', label: 'nav.employees' }
  ]
};

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <Settings />
    </Suspense>
  );
}

function Settings() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const token =
    typeof window !== 'undefined' ? localStorage.getItem('tid') : null;
  const access = useMyAccess(token);

  const allowed = useMemo(() => {
    if (!access) return [];
    const hr = access.baseRole === 'HR_ADMIN';
    return TABS.filter(
      (tab) => hr || tab.permissions.some((p) => access.permissions.includes(p))
    );
  }, [access]);

  const asked = params.get('tab') as TabKey | null;
  const [tab, setTab] = useState<TabKey>(asked || 'company');
  useEffect(() => {
    if (allowed.length && !allowed.some((a) => a.key === tab))
      setTab(allowed[0].key);
  }, [allowed, tab]);

  const go = (key: TabKey) => {
    setTab(key);
    router.replace(`?tab=${key}`, { scroll: false }); // a new section starts on its first sub-tab
  };

  const current = allowed.find((a) => a.key === tab);

  // In the scrolling row, keep the open section in view (it may be off-screen after a link or reload)
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = navRef.current?.querySelector<HTMLElement>(
      '[aria-current="page"]'
    );
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [tab, allowed.length]);

  return (
    <div className="h-full overflow-y-auto px-5 py-5">
      <PageHeader
        icon={<Setting4 size="24" variant="Bold" color="#4F46E5" />}
        title={t('settings.title')}
        subtitle={t('settings.subtitle')}
      />

      {!access ? (
        <div className="space-y-4">
          {/* section buttons, then the section's content */}
          <div className="flex gap-2 overflow-hidden">
            {[0, 1, 2, 3, 4].map((i) => (
              <Skeleton
                key={i}
                className="h-10 w-32 flex-shrink-0 rounded-xl"
              />
            ))}
          </div>
          <PanelSkeleton rows={5} />
        </div>
      ) : allowed.length === 0 ? (
        <p className="rounded-2xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500 dark:border-gray-800 dark:bg-gray-900">
          {t('settings.noAccess')}
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[248px_minmax(0,1fr)] 2xl:gap-5">
          {/* Sections: a column only on very wide screens; otherwise a scrolling row above the content,
              so the content (tables, tab rows, toolbars) gets the full width. */}
          <nav
            ref={navRef}
            className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 2xl:mx-0 2xl:flex-col 2xl:gap-1 2xl:overflow-visible 2xl:px-0 2xl:pb-0"
            aria-label={t('settings.title')}
          >
            {GROUPS.filter((g) => allowed.some((x) => x.group === g)).map(
              (g, i) => (
                <div
                  key={g}
                  className={`flex gap-2 2xl:flex-col 2xl:gap-1 ${
                    i > 0
                      ? 'border-l border-gray-200 pl-2 dark:border-gray-800 2xl:mt-4 2xl:border-l-0 2xl:border-t 2xl:pl-0 2xl:pt-4 2xl:dark:border-gray-800'
                      : ''
                  }`}
                >
                  <p className="hidden px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400 2xl:block">
                    {t(`settings.group.${g}`)}
                  </p>
                  {allowed
                    .filter((x) => x.group === g)
                    .map(({ key, icon: Icon, color }) => {
                      const on = key === tab;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => go(key)}
                          aria-current={on ? 'page' : undefined}
                          className={`flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-left transition 2xl:w-full 2xl:gap-3 2xl:whitespace-normal 2xl:py-2.5 ${
                            on
                              ? 'bg-white shadow-sm ring-1 ring-indigo-200 dark:bg-gray-900 dark:ring-indigo-500/40'
                              : 'hover:bg-gray-100/80 dark:hover:bg-gray-900/60'
                          }`}
                        >
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg 2xl:h-9 2xl:w-9"
                            style={{ background: `${color}1A` }}
                          >
                            <Icon size={18} color={color} variant="Bold" />
                          </span>
                          <span className="min-w-0">
                            <span
                              className={`block text-sm ${
                                on
                                  ? 'font-semibold text-gray-900 dark:text-white'
                                  : 'font-medium text-gray-700 dark:text-gray-300'
                              }`}
                            >
                              {t(`settings.tab.${key}`)}
                            </span>
                            <span className="hidden truncate text-[11px] text-gray-500 2xl:block">
                              {t(`settings.tabHint.${key}`)}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                </div>
              )
            )}
          </nav>

          {current && (
            <section className="min-w-0 rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-4 py-4 dark:border-gray-800 sm:px-6">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-10 w-10 items-center justify-center rounded-xl"
                    style={{ background: `${current.color}1A` }}
                  >
                    <current.icon
                      size={20}
                      color={current.color}
                      variant="Bold"
                    />
                  </span>
                  <div>
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                      {t(`settings.tab.${current.key}`)}
                    </h2>
                    <p className="text-sm text-gray-500">
                      {t(`settings.desc.${current.key}`)}
                    </p>
                  </div>
                </div>
              </header>
              <div className="px-4 py-4 sm:px-6 sm:py-5">
                {current.key === 'company' && (
                  <div className="space-y-8">
                    <CompanyInfo />
                    <section className="border-t pt-6 dark:border-white/10">
                      <h3 className="mb-4 font-semibold">
                        {t('companyInfo.brandingTitle')}
                      </h3>
                      <CompanyBranding />
                    </section>
                  </div>
                )}
                {current.key === 'work' && <CompanyPolicies />}
                {current.key === 'org' && <OrgSetup />}
                {current.key === 'policies' && <PoliciesManager />}
                {current.key === 'forms' && <RequestFormsManager />}
                {current.key === 'roles' && <RolesSettings embedded />}
                {current.key === 'leave' && <LeaveOperations embedded />}
                {current.key === 'overtime' && <OvertimeOperations embedded />}
                {current.key === 'attendance' && (
                  <AttendanceOperations embedded />
                )}
              </div>
              {RELATED[current.key] && (
                <footer className="flex flex-wrap items-center gap-2 border-t border-gray-100 px-4 py-3 dark:border-gray-800 sm:px-6">
                  <span className="text-xs text-gray-400">
                    {t('settings.related.title')}
                  </span>
                  {RELATED[current.key]!.map((r) => (
                    <Link
                      key={r.href}
                      href={r.href}
                      className="inline-flex items-center gap-1 rounded-full bg-gray-50 px-3 py-1 text-xs font-medium text-gray-700 hover:bg-indigo-50 hover:text-indigo-700 dark:bg-gray-800 dark:text-gray-200"
                    >
                      {t(r.label)}
                      <ArrowRight2 size={12} color="currentColor" />
                    </Link>
                  ))}
                </footer>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
