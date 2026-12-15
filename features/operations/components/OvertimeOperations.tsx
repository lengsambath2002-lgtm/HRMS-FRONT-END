'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { Button, Select, SelectItem } from '@nextui-org/react';
import toast from 'react-hot-toast';
import {
  Book1,
  Add,
  Briefcase,
  CalendarEdit,
  DocumentDownload,
  MoneyRecive,
  Profile2User,
  Timer1,
  TimerPause
} from 'iconsax-react';
import RulePolicy from '@/features/policies/components/RulePolicy';
import {
  JobTypeDialog,
  JobTypePeopleTable,
  JobTypesGrid
} from '@/features/overtime/components/JobTypesPanel';
import {
  JobType,
  JobTypePerson,
  jobTypePeople,
  listJobTypes
} from '@/features/overtime/api/jobTypes';
import { errorMessage } from '@/features/employees/api/management';
import OpsShell, { OpsTab } from '@/features/operations/components/OpsShell';
import {
  MonthSelect,
  SearchBox,
  UnitFilter,
  useUnits,
  YearSelect
} from '@/features/operations/components/controls';
import MonthWorkingDaysView from '@/features/schedule/components/MonthWorkingDaysView';
import OvertimeBalancesView from '@/features/overtime/components/OvertimeBalancesView';
import OvertimePayroll from '@/features/salary/components/OvertimePayroll';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const TABS: OpsTab[] = [
  {
    key: 'balances',
    icon: TimerPause,
    permission: 'overtime.policy',
    color: '#D97706'
  },
  {
    key: 'workingdays',
    icon: CalendarEdit,
    permission: 'overtime.policy',
    color: '#0891B2'
  },
  {
    key: 'jobtypes',
    icon: Briefcase,
    permission: 'overtime.policy',
    color: '#7C3AED'
  },
  {
    key: 'jobpeople',
    icon: Profile2User,
    permission: 'overtime.policy',
    color: '#059669'
  },
  {
    key: 'policy',
    icon: Book1,
    permission: 'overtime.policy',
    color: '#DB2777'
  },
  {
    key: 'payroll',
    icon: MoneyRecive,
    // /admin/salary-import is for HR admins only: no company role carries this key, so OpsShell
    // shows the tab to HR admins alone (it always opens every tab for them).
    permission: 'hr.admin.only',
    color: '#16A34A'
  }
];

/** Overtime limits and the working days overtime pay is based on. */
/** The overtime operations; `embedded` shows them as a section of Settings. */
export function OvertimeOperations({
  embedded = false
}: {
  embedded?: boolean;
}) {
  const { t } = useI18n();
  const units = useUnits();
  const [unitCode, setUnitCode] = useState('');
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [year, setYear] = useState(new Date().getFullYear());
  const [initOpen, setInitOpen] = useState(false);
  const [wdYear, setWdYear] = useState(new Date().getFullYear());
  const [wdAdd, setWdAdd] = useState(false);
  const [types, setTypes] = useState<JobType[] | null>(null);
  const [people, setPeople] = useState<JobTypePerson[] | null>(null);
  const [editingType, setEditingType] = useState<JobType | 'new' | null>(null);
  const [typeFilter, setTypeFilter] = useState('');
  const loadTypes = useCallback(() => {
    listJobTypes()
      .then((r) => setTypes(r.data.payload))
      .catch((e) => toast.error(errorMessage(e)));
    jobTypePeople()
      .then((r) => setPeople(r.data.payload))
      .catch(() => setPeople([]));
  }, []);
  useEffect(loadTypes, [loadTypes]);

  return (
    <>
      <OpsShell
        embedded={embedded}
        icon={<Timer1 size="24" variant="Bold" color="#596AF4" />}
        title={t('otops.title')}
        subtitle={t('otops.subtitle')}
        tabs={TABS}
        i18nPrefix="otops"
        render={(tab, access) =>
          tab === 'policy'
            ? { content: <RulePolicy area="overtime" /> }
            : tab === 'payroll'
            ? { content: <OvertimePayroll /> }
            : tab === 'jobtypes'
            ? {
                toolbar: (
                  <Button
                    size="sm"
                    color="primary"
                    className="bg-indigo-600"
                    startContent={<Add size={16} color="currentColor" />}
                    onPress={() => setEditingType('new')}
                  >
                    {t('jtypes.add')}
                  </Button>
                ),
                content: (
                  <JobTypesGrid
                    types={types}
                    onEdit={setEditingType}
                    onChanged={(list) => {
                      setTypes(list);
                      loadTypes();
                    }}
                    onShowPeople={(code) => {
                      setTypeFilter(code);
                      access.go('jobpeople');
                    }}
                  />
                )
              }
            : tab === 'jobpeople'
            ? {
                toolbar: (
                  <>
                    <SearchBox value={search} onChange={setSearch} />
                    <UnitFilter
                      units={units}
                      value={unitCode}
                      onChange={setUnitCode}
                    />
                    <Select
                      size="sm"
                      variant="bordered"
                      aria-label={t('jtypes.jobType')}
                      placeholder={t('jtypes.allTypes')}
                      className="w-52"
                      selectedKeys={
                        typeFilter ? new Set([typeFilter]) : new Set()
                      }
                      onSelectionChange={(k) =>
                        setTypeFilter(String(Array.from(k)[0] ?? ''))
                      }
                      items={[
                        { key: '', text: t('jtypes.allTypes') },
                        ...(types || []).map((j) => ({
                          key: j.code,
                          text: j.name
                        }))
                      ]}
                    >
                      {(o) => <SelectItem key={o.key}>{o.text}</SelectItem>}
                    </Select>
                  </>
                ),
                content: (
                  <JobTypePeopleTable
                    people={people}
                    types={types || []}
                    search={search}
                    unitCode={unitCode}
                    typeFilter={typeFilter}
                    onChanged={loadTypes}
                  />
                )
              }
            : tab === 'balances'
            ? {
                toolbar: (
                  <>
                    <SearchBox value={search} onChange={setSearch} />
                    <UnitFilter
                      units={units}
                      value={unitCode}
                      onChange={setUnitCode}
                    />
                    <MonthSelect value={month} onChange={setMonth} />
                    <YearSelect value={year} onChange={setYear} />
                    <Button
                      size="sm"
                      color="primary"
                      className="bg-indigo-600"
                      startContent={<Add size={16} color="currentColor" />}
                      onPress={() => setInitOpen(true)}
                    >
                      {t('ops.initMonth')}
                    </Button>
                  </>
                ),
                content: (
                  <OvertimeBalancesView
                    selectedMonth={month}
                    selectedYear={year}
                    onMonthChange={setMonth}
                    onYearChange={setYear}
                    isInitializeModalOpenProp={initOpen}
                    setIsInitializeModalOpenProp={setInitOpen}
                    searchQueryProp={search}
                    setSearchQueryProp={setSearch}
                    canManage
                    departmentCode={unitCode}
                  />
                )
              }
            : {
                toolbar: (
                  <>
                    <YearSelect value={wdYear} onChange={setWdYear} />
                    <Button
                      size="sm"
                      color="primary"
                      className="bg-indigo-600"
                      startContent={<Add size={16} color="currentColor" />}
                      onPress={() => setWdAdd(true)}
                    >
                      {t('ops.addMonth')}
                    </Button>
                  </>
                ),
                content: (
                  <>
                    <MonthWorkingDaysView
                      selectedYear={wdYear}
                      onYearChange={setWdYear}
                      addModalOpen={wdAdd}
                      onAddModalOpenChange={setWdAdd}
                    />
                    {/* the payroll report moved to this page's own payroll tab (HR admins) */}
                    {access.can('hr.admin.only') && (
                      <p className="mt-3 flex items-center gap-2 px-1 text-xs text-gray-500">
                        <DocumentDownload size={14} color="currentColor" />
                        {t('otops.reportHint')}{' '}
                        <button
                          type="button"
                          onClick={() => access.go('payroll')}
                          className="font-medium text-indigo-600 hover:underline"
                        >
                          {t('otops.tab.payroll')}
                        </button>
                      </p>
                    )}
                  </>
                )
              }
        }
      />
      <JobTypeDialog
        value={editingType}
        onClose={() => setEditingType(null)}
        onSaved={(list) => {
          setTypes(list);
          loadTypes();
        }}
      />
    </>
  );
}
