'use client';
import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { PanelSkeleton } from '@/components/ui/skeletons';
import {
  ArrowRight2,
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
import { LeaveOperations } from '@/features/operations/components/LeaveOperations';
import { OvertimeOperations } from '@/features/operations/components/OvertimeOperations';
import {
  AttendanceOperations,
  ATTENDANCE_TAB_PERMISSIONS
} from '@/features/operations/components/AttendanceOperations';
import SectionNav from '@/features/operations/components/SectionNav';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { buttonVariants } from '@/components/ui/button';
import CompanyBranding from '@/features/settings/components/CompanyBranding';
import CompanyInfo from '@/features/settings/components/CompanyInfo';
import CompanyPolicies from '@/features/policies/components/CompanyPolicies';
import RolesSettings from '@/features/settings/components/RolesSettings';
import RequestFormsManager from '@/features/requests/components/forms/RequestFormsManager';
import { useMyAccess } from '@/hooks/useNavAccess';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { cn } from '@/lib/utils';

/**
 * The one place for the company's setup and HR operations (docs/UI_REVIEW.md §4.5). Company: profile,
 * sign-in, roles. Operations: leave, overtime and attendance, each with its own tabs (kept in ?sub=).
 * A section shows when the role has any of its permissions; HR admins see them all. A section whose
 * sub-tabs the role can't open is hidden too, so no section opens onto "no access".
 */
const TABS = [
  {
    key: 'company',
    group: 'company',
    icon: Building4,
    permissions: ['settings.manage']
  },
  {
    key: 'work',
    group: 'company',
    icon: Key,
    permissions: ['settings.manage']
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
    ]
  },
  {
    key: 'forms',
    group: 'company',
    icon: DocumentText,
    permissions: ['settings.manage']
  },
  {
    key: 'roles',
    group: 'company',
    icon: ShieldTick,
    permissions: ['roles.manage']
  },
  {
    key: 'leave',
    group: 'ops',
    icon: Briefcase,
    permissions: ['leave.policy']
  },
  {
    key: 'overtime',
    group: 'ops',
    icon: TimerPause,
    permissions: ['overtime.policy']
  },
  {
    key: 'attendance',
    group: 'ops',
    icon: WatchStatus,
    permissions: ['attendance.policy', 'settings.manage']
  }
] as const;
const GROUPS = ['company', 'ops'] as const;

type TabKey = (typeof TABS)[number]['key'];

/** Sections whose sub-tabs need their own permissions (beyond the section's): open only if one applies. */
const SUB_TAB_PERMISSIONS: Partial<Record<TabKey, readonly string[]>> = {
  attendance: ATTENDANCE_TAB_PERMISSIONS
};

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
    const has = (perms: readonly string[]) =>
      perms.some((p) => access.permissions.includes(p));
    return TABS.filter(
      (tab) =>
        hr ||
        (has(tab.permissions) &&
          // presentation only (E1): hide a section whose sub-tabs are all closed to this role
          (!SUB_TAB_PERMISSIONS[tab.key] || has(SUB_TAB_PERMISSIONS[tab.key]!)))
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
  const groups = GROUPS.filter((g) => allowed.some((x) => x.group === g)).map(
    (g) => ({
      key: g,
      label: t(`settings.group.${g}`),
      items: allowed
        .filter((x) => x.group === g)
        .map(({ key, icon }) => ({
          key,
          icon,
          label: t(`settings.tab.${key}`),
          hint: t(`settings.tabHint.${key}`)
        }))
    })
  );

  return (
    <PageShell width="full">
      <PageHeader
        icon={<Setting4 size="24" variant="Bold" color="currentColor" />}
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
                className="h-10 w-32 flex-shrink-0 rounded-lg"
              />
            ))}
          </div>
          <PanelSkeleton rows={5} />
        </div>
      ) : allowed.length === 0 ? (
        <EmptyState
          icon={<Setting4 size={40} color="currentColor" />}
          title={t('settings.noAccess')}
        />
      ) : (
        <div className="flex flex-col gap-4 2xl:flex-row 2xl:items-start 2xl:gap-6">
          <SectionNav
            label={t('settings.title')}
            groups={groups}
            current={tab}
            onSelect={(k) => go(k as TabKey)}
          />

          {current && (
            <Card className="min-w-0 flex-1">
              <header className="flex items-start gap-3 border-b border-border px-4 py-4 sm:px-5">
                <span
                  aria-hidden
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"
                >
                  <current.icon size={20} color="currentColor" variant="Bold" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-lg font-semibold text-foreground">
                    {t(`settings.tab.${current.key}`)}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {t(`settings.desc.${current.key}`)}
                  </p>
                </div>
              </header>
              <div className="p-4 sm:p-5">
                {current.key === 'company' && (
                  <div className="space-y-6">
                    <CompanyInfo />
                    <section
                      aria-labelledby="settings-branding"
                      className="space-y-4 border-t border-border pt-6"
                    >
                      <h3
                        id="settings-branding"
                        className="text-base font-semibold text-foreground"
                      >
                        {t('companyInfo.brandingTitle')}
                      </h3>
                      <CompanyBranding />
                    </section>
                  </div>
                )}
                {current.key === 'work' && <CompanyPolicies />}
                {current.key === 'org' && <OrgSetup />}
                {current.key === 'forms' && <RequestFormsManager />}
                {current.key === 'roles' && <RolesSettings embedded />}
                {current.key === 'leave' && <LeaveOperations embedded />}
                {current.key === 'overtime' && <OvertimeOperations embedded />}
                {current.key === 'attendance' && (
                  <AttendanceOperations embedded />
                )}
              </div>
              {RELATED[current.key] && (
                <footer className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-3 sm:px-5">
                  <span className="text-xs text-muted-foreground">
                    {t('settings.related.title')}
                  </span>
                  {RELATED[current.key]!.map((r) => (
                    <Link
                      key={r.href}
                      href={r.href}
                      className={cn(
                        buttonVariants({ variant: 'secondary', size: 'sm' })
                      )}
                    >
                      {t(r.label)}
                      <ArrowRight2 size={14} color="currentColor" aria-hidden />
                    </Link>
                  ))}
                </footer>
              )}
            </Card>
          )}
        </div>
      )}
    </PageShell>
  );
}
