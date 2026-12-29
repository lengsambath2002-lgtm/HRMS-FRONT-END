'use client';
import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Hierarchy2 } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
    <PageShell width="full">
      <PageHeader
        icon={<Hierarchy2 size="22" variant="Bold" color="currentColor" />}
        title={t('org.title')}
        subtitle={t('org.subtitle')}
      />
      {/* page tabs: underline, scrolls sideways on phones (arrow keys move between tabs) */}
      <Tabs value={tab} onValueChange={(k) => go(String(k))}>
        <TabsList variant="underline" aria-label={t('empxOrg.views')}>
          {TABS.map((key) => (
            <TabsTrigger key={key} value={key}>
              {t(`org.tab.${key}`)}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="overview">
          {tab === 'overview' && <OrgOverview goTo={go} />}
        </TabsContent>
        <TabsContent value="chart">
          {tab === 'chart' && (
            <OrgChart
              canEdit={can('departments.manage')}
              canMovePeople={can('employees.manage')}
            />
          )}
        </TabsContent>
        <TabsContent value="table">
          {tab === 'table' && <OrgTable />}
        </TabsContent>
        <TabsContent value="reporting">
          {tab === 'reporting' && <ReportingView />}
        </TabsContent>
      </Tabs>
    </PageShell>
  );
}
