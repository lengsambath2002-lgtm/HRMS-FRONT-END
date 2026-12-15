'use client';
import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Tab, Tabs } from '@nextui-org/react';
import { Hierarchy2 } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import { getMyAccess } from '@/features/employees/api/management';
import OrgOverview from '@/features/org/components/OrgOverview';
import OrgChart from '@/features/org/components/OrgChart';
import ReportingView from '@/features/org/components/ReportingView';
import OrgTable from '@/features/org/components/OrgTable';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const TABS = ['overview', 'chart', 'table', 'reporting'];
/** Editing tabs that moved to Settings → Organization structure. */
const SETUP_TABS = ['structure', 'jobs', 'workflows'];

/**
 * Looking at the company's organization: overview, org chart and reporting lines. Units, jobs and approval
 * workflows are edited in Settings → Organization structure.
 */
export default function OrganizationPage() {
  return (
    <Suspense fallback={null}>
      <Organization />
    </Suspense>
  );
}

function Organization() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get('tab');
  const [tab, setTab] = useState(
    asked && TABS.includes(asked) ? asked : 'overview'
  );
  // Old links to the editing tabs open them in Settings.
  useEffect(() => {
    if (asked && SETUP_TABS.includes(asked))
      router.replace(`/admin/snp?tab=org&sub=${asked}`);
  }, [asked, router]);
  const [perms, setPerms] = useState<Set<string>>(new Set());
  const [hr, setHr] = useState(false);

  useEffect(() => {
    getMyAccess()
      .then((r) => {
        const p = r.data?.payload || {};
        const list: string[] = p.permissions || [];
        setPerms(new Set(list));
        setHr(p.baseRole === 'HR_ADMIN');
        const editor =
          p.baseRole === 'HR_ADMIN' ||
          [
            'departments.manage',
            'employees.manage',
            'jobs.manage',
            'workflows.manage'
          ].some((k) => list.includes(k));
        // people who only look start on the chart
        if (!editor && !params.get('tab')) setTab('chart');
      })
      .catch(() => setPerms(new Set()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const can = (p: string) => hr || perms.has(p);
  const editor =
    hr ||
    [
      'departments.manage',
      'employees.manage',
      'jobs.manage',
      'workflows.manage'
    ].some((k) => perms.has(k));
  const go = (key: string) => {
    if (SETUP_TABS.includes(key)) {
      // the overview's cards point at units and jobs: editors go to Settings, others to the chart
      if (editor) return router.push(`/admin/snp?tab=org&sub=${key}`);
      key = 'chart';
    }
    setTab(key);
    router.replace(`?tab=${key}`, { scroll: false });
  };

  return (
    <div className="h-full overflow-y-auto px-5 py-5">
      <PageHeader
        icon={<Hierarchy2 size="24" variant="Bold" color="#596AF4" />}
        title={t('org.title')}
        subtitle={t('org.subtitle')}
      />
      {/* phones: the tab row scrolls sideways; the fade on the right shows there is more */}
      <div className="relative mb-4">
        <Tabs
          selectedKey={tab}
          onSelectionChange={(k) => go(String(k))}
          variant="underlined"
          color="primary"
          classNames={{
            base: 'w-full',
            tabList: 'gap-5 overflow-x-auto pr-8 md:pr-0'
          }}
        >
          {TABS.map((key) => (
            <Tab key={key} title={t(`org.tab.${key}`)} />
          ))}
        </Tabs>
        <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent md:hidden" />
      </div>
      {tab === 'overview' && <OrgOverview goTo={go} />}
      {tab === 'chart' && (
        <OrgChart
          canEdit={can('departments.manage')}
          canMovePeople={can('employees.manage')}
        />
      )}
      {tab === 'table' && <OrgTable />}
      {tab === 'reporting' && <ReportingView />}
    </div>
  );
}
