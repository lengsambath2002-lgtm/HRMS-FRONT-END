'use client';
import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Tab, Tabs } from '@nextui-org/react';
import { Hierarchy2 } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import { getMyAccess } from '@/backend/management';
import OrgOverview from '@/components/org/OrgOverview';
import OrgStructure from '@/components/org/OrgStructure';
import OrgChart from '@/components/org/OrgChart';
import JobCatalog from '@/components/org/JobCatalog';
import ReportingView from '@/components/org/ReportingView';
import WorkflowsView from '@/components/org/WorkflowsView';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const TABS = ['overview', 'structure', 'chart', 'jobs', 'reporting', 'workflows'];

/** The company's organization: units, people, org chart, jobs, reporting lines and approval workflows. */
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
  const [tab, setTab] = useState(params.get('tab') || 'overview');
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
          ['departments.manage', 'employees.manage', 'jobs.manage', 'workflows.manage'].some((k) => list.includes(k));
        // people who only look start on the chart
        if (!editor && !params.get('tab')) setTab('chart');
      })
      .catch(() => setPerms(new Set()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const can = (p: string) => hr || perms.has(p);
  const go = (key: string) => {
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
      <Tabs
        selectedKey={tab}
        onSelectionChange={(k) => go(String(k))}
        variant="underlined"
        color="primary"
        classNames={{ base: 'mb-4', tabList: 'gap-5' }}
      >
        {TABS.map((key) => (
          <Tab key={key} title={t(`org.tab.${key}`)} />
        ))}
      </Tabs>
      {tab === 'overview' && <OrgOverview goTo={go} />}
      {tab === 'structure' && (
        <OrgStructure canEdit={can('departments.manage')} canMovePeople={can('employees.manage')} />
      )}
      {tab === 'chart' && <OrgChart />}
      {tab === 'jobs' && <JobCatalog canEdit={can('jobs.manage')} />}
      {tab === 'reporting' && <ReportingView />}
      {tab === 'workflows' && <WorkflowsView canEdit={can('workflows.manage')} />}
    </div>
  );
}
