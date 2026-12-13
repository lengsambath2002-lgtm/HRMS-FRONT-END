'use client';
import React, { useState } from 'react';
import { Button } from '@nextui-org/react';
import { Add, Book1, Briefcase, DocumentText, Wallet3 } from 'iconsax-react';
import RulePolicy from '@/features/policies/components/RulePolicy';
import OpsShell, { OpsTab } from '@/features/operations/components/OpsShell';
import {
  SearchBox,
  UnitFilter,
  useUnits,
  YearSelect
} from '@/features/operations/components/controls';
import LeaveBalancesTable from '@/features/leave/components/LeaveBalancesTable';
import CompanyLeaveTypes from '@/features/settings/components/CompanyLeaveTypes';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const TABS: OpsTab[] = [
  {
    key: 'balances',
    icon: Wallet3,
    permission: 'leave.policy',
    color: '#4F46E5'
  },
  {
    key: 'entitlements',
    icon: DocumentText,
    permission: 'leave.policy',
    color: '#059669'
  },
  { key: 'policy', icon: Book1, permission: 'leave.policy', color: '#DB2777' }
];

/** Leave balances and entitlements that HR keeps up to date. */
/** The leave operations; `embedded` shows them as a section of Settings. */
export function LeaveOperations({ embedded = false }: { embedded?: boolean }) {
  const { t } = useI18n();
  const units = useUnits();
  const [unitCode, setUnitCode] = useState('');
  const [search, setSearch] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [initOpen, setInitOpen] = useState(false);

  return (
    <OpsShell
      embedded={embedded}
      icon={<Briefcase size="24" variant="Bold" color="#596AF4" />}
      title={t('ops.title')}
      subtitle={t('ops.subtitle')}
      tabs={TABS}
      i18nPrefix="ops"
      render={(tab) =>
        tab === 'balances'
          ? {
              toolbar: (
                <>
                  <SearchBox value={search} onChange={setSearch} />
                  <UnitFilter
                    units={units}
                    value={unitCode}
                    onChange={setUnitCode}
                  />
                  <YearSelect value={year} onChange={setYear} />
                  <Button
                    size="sm"
                    color="primary"
                    className="bg-indigo-600"
                    startContent={<Add size={16} color="currentColor" />}
                    onPress={() => setInitOpen(true)}
                  >
                    {t('ops.initYear')}
                  </Button>
                </>
              ),
              content: (
                <LeaveBalancesTable
                  year={year}
                  search={search}
                  unitCode={unitCode}
                  startOpen={initOpen}
                  setStartOpen={setInitOpen}
                />
              )
            }
          : tab === 'policy'
          ? { content: <RulePolicy area="leave" /> }
          : { content: <CompanyLeaveTypes /> }
      }
    />
  );
}
