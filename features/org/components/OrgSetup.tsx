'use client';
import React from 'react';
import { Briefcase, Hierarchy2, TaskSquare } from 'iconsax-react';
import OpsShell, { OpsTab } from '@/features/operations/components/OpsShell';
import OrgStructure from '@/features/org/components/OrgStructure';
import JobCatalog from '@/features/org/components/JobCatalog';
import WorkflowsView from '@/features/org/components/WorkflowsView';

const TABS: OpsTab[] = [
  {
    key: 'structure',
    icon: Hierarchy2,
    permission: ['departments.manage', 'employees.manage'],
    color: '#4F46E5'
  },
  { key: 'jobs', icon: Briefcase, permission: 'jobs.manage', color: '#D97706' },
  {
    key: 'workflows',
    icon: TaskSquare,
    permission: 'workflows.manage',
    color: '#059669'
  }
];

/**
 * Editing the company's organization (a section of Settings): units and who works where, the job catalogue,
 * and approval workflows. Looking at the organization stays in My workspace → Organization.
 */
export default function OrgSetup() {
  return (
    <OpsShell
      embedded
      icon={null}
      title=""
      subtitle=""
      tabs={TABS}
      i18nPrefix="orgset"
      render={(tab, access) => ({
        content:
          tab === 'structure' ? (
            <OrgStructure
              canEdit={access.can('departments.manage')}
              canMovePeople={access.can('employees.manage')}
            />
          ) : tab === 'jobs' ? (
            <JobCatalog canEdit={access.can('jobs.manage')} />
          ) : (
            <WorkflowsView canEdit={access.can('workflows.manage')} />
          )
      })}
    />
  );
}
