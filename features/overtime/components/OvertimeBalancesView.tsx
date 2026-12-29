'use client';
import { confirmAction } from '@/components/ui/confirm';

import React, { useEffect, useState, useMemo } from 'react';
import {
  Input,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter
} from '@nextui-org/react';
import { Timer1 } from 'iconsax-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { Pagination } from '@/components/pagination/Pagination';
import { errorMessage } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { JobType, listJobTypes } from '@/features/overtime/api/jobTypes';
import toast from 'react-hot-toast';
import {
  getAllUsersOvertimeBalances,
  updateOvertimeBalance,
  initializeOvertimeBalance,
  missingOvertimePeople,
  deleteOvertimeMonth
} from '@/features/overtime/api/overtimeBalances';

const YEARS = ((): number[] => {
  const currentYear = new Date().getFullYear();
  const years: number[] = [];
  for (let y = currentYear + 1; y >= 2020; y--) years.push(y);
  return years;
})();

export interface OvertimeBalanceRecord {
  loginId?: string;
  userId?: string;
  fullName?: string;
  validFrom?: string;
  validUntil?: string;
  subordinateName?: string;
  departmentName?: string;
  monthlyLimitHours?: number;
  remainingHours?: number;
  hoursUsed?: number;
  remainingHoursFormatted?: string;
  hoursUsedFormatted?: string;
  [key: string]: any;
}

export interface OvertimeBalancesViewProps {
  selectedMonth?: number;
  selectedYear?: number;
  onMonthChange?: (month: number) => void;
  onYearChange?: (year: number) => void;
  /** If true, show Initialize and Edit actions (e.g. for HR_ADMIN) */
  canManage?: boolean;
  departmentCode?: string;
  /** Controlled init modal open (when provided, parent controls from header) */
  isInitializeModalOpenProp?: boolean;
  setIsInitializeModalOpenProp?: (open: boolean) => void;
  /** When provided, search is controlled from parent (e.g. header); view uses for filtering */
  searchQueryProp?: string;
  setSearchQueryProp?: (value: string) => void;
}

function normalizePayload(data: any): OvertimeBalanceRecord[] {
  if (Array.isArray(data)) return data;
  if (data?.data && Array.isArray(data.data)) return data.data;
  if (data?.payload && Array.isArray(data.payload)) return data.payload;
  return [];
}

export default function OvertimeBalancesView({
  selectedMonth: selectedMonthProp,
  selectedYear: selectedYearProp,
  onMonthChange,
  onYearChange,
  canManage = false,
  departmentCode,
  isInitializeModalOpenProp,
  setIsInitializeModalOpenProp,
  searchQueryProp,
  setSearchQueryProp
}: OvertimeBalancesViewProps = {}) {
  const { t, lang } = useI18n();
  const now = new Date();
  const [internalMonth, setInternalMonth] = useState(now.getMonth() + 1);
  const [internalYear, setInternalYear] = useState(now.getFullYear());
  const selectedMonth = selectedMonthProp ?? internalMonth;
  const setSelectedMonth = onMonthChange ?? setInternalMonth;
  const selectedYear = selectedYearProp ?? internalYear;
  const setSelectedYear = onYearChange ?? setInternalYear;

  const [list, setList] = useState<OvertimeBalanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [internalSearch, setInternalSearch] = useState('');
  const search = searchQueryProp ?? internalSearch;
  const setSearch = setSearchQueryProp ?? setInternalSearch;
  const [internalInitModalOpen, setInternalInitModalOpen] = useState(false);
  const initModalOpen = isInitializeModalOpenProp ?? internalInitModalOpen;
  const setInitModalOpen =
    setIsInitializeModalOpenProp ?? setInternalInitModalOpen;
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editRow, setEditRow] = useState<OvertimeBalanceRecord | null>(null);
  const [editLimitHours, setEditLimitHours] = useState<string>('');
  const [saving, setSaving] = useState(false);
  // the period to generate: start date and end date (each month inside it gets its own limit)
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
  const [initFrom, setInitFrom] = useState(
    iso(new Date(now.getFullYear(), now.getMonth(), 1))
  );
  const [initUntil, setInitUntil] = useState(
    iso(new Date(now.getFullYear(), now.getMonth() + 1, 0))
  );
  const initMonth = selectedMonth;
  const initYear = selectedYear;
  const locale = lang === 'km' ? 'km-KH' : 'en-US';
  /** "March 2026" in the UI language */
  const monthLabel = (m: number, y: number) =>
    new Date(y, m - 1, 1).toLocaleDateString(locale, {
      month: 'long',
      year: 'numeric'
    });
  const fmtDay = (d?: string) =>
    d
      ? new Date(d + 'T00:00:00').toLocaleDateString(locale, {
          day: 'numeric',
          month: 'short'
        })
      : '';
  const today = iso(now);
  // Job types of the company and the limit each gets in the month being started
  const [jobTypes, setJobTypes] = useState<JobType[]>([]);
  const [limits, setLimits] = useState<Record<string, string>>({});
  useEffect(() => {
    listJobTypes()
      .then((r) => setJobTypes(r.data.payload || []))
      .catch(() => setJobTypes([]));
  }, [initModalOpen]);
  useEffect(() => {
    if (initModalOpen)
      setLimits(
        Object.fromEntries(
          jobTypes.map((j) => [j.code, String(j.monthlyLimitHours)])
        )
      );
  }, [initModalOpen, jobTypes]);
  const jobTypeName = (code?: string | null) =>
    jobTypes.find((j) => j.code === code)?.name ?? code ?? '-';
  const [initializing, setInitializing] = useState(false);

  const fetchData = async (month: number, year: number) => {
    setLoading(true);
    setLoadError(null);
    try {
      const raw = await getAllUsersOvertimeBalances(month, year);
      const data = normalizePayload(raw);
      setList(Array.isArray(data) ? data : []);
    } catch (e: any) {
      setLoadError(t('obal.loadFailed', { msg: errorMessage(e) }));
      setList([]);
    } finally {
      setLoading(false);
    }
  };

  // People who joined after the month was started (or were missed) and have no record yet
  const [missing, setMissing] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const loadMissing = (month: number, year: number) =>
    missingOvertimePeople(year, month)
      .then((r) => setMissing(r?.missing || []))
      .catch(() => setMissing([]));
  const addMissing = async () => {
    setAdding(true);
    try {
      // starting a month again only adds the people who have no record, each with their job type's limit
      await initializeOvertimeBalance({
        year: selectedYear,
        month: selectedMonth,
        limitsByJobType: {}
      });
      toast.success(
        missing.length === 1
          ? t('obal.addedOne')
          : t('obal.added', { n: missing.length })
      );
      fetchData(selectedMonth, selectedYear);
      loadMissing(selectedMonth, selectedYear);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setAdding(false);
    }
  };

  useEffect(() => {
    fetchData(selectedMonth, selectedYear);
    if (canManage) loadMissing(selectedMonth, selectedYear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMonth, selectedYear]);

  const filteredList = useMemo(() => {
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (row) =>
        (row.fullName ?? row.subordinateName ?? '').toLowerCase().includes(q) ||
        (row.departmentName ?? '').toLowerCase().includes(q) ||
        (row.loginId ?? row.userId ?? '').toLowerCase().includes(q)
    );
  }, [list, search]);

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const pages = Math.max(1, Math.ceil(filteredList.length / rowsPerPage));
  const paginatedList = filteredList.slice(
    (page - 1) * rowsPerPage,
    page * rowsPerPage
  );

  const handleRowsPerPageChange = (rows: number) => {
    setRowsPerPage(rows);
    setPage(1);
  };

  useEffect(() => {
    setPage(1);
  }, [filteredList.length]);

  const openEdit = (row: OvertimeBalanceRecord) => {
    setEditRow(row);
    setEditLimitHours(String(row.monthlyLimitHours ?? ''));
    setEditModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editRow) return;
    const loginId = editRow.loginId ?? editRow.userId;
    if (!loginId) {
      toast.error(t('obal.noUser'));
      return;
    }
    const hours = Number(editLimitHours);
    if (Number.isNaN(hours) || hours < 0) {
      toast.error(t('obal.badLimit'));
      return;
    }
    setSaving(true);
    try {
      const response = await updateOvertimeBalance(loginId, {
        month: selectedMonth,
        year: selectedYear,
        monthlyLimitHours: hours
      });
      toast.success(response.message);
      setEditModalOpen(false);
      setEditRow(null);
      fetchData(selectedMonth, selectedYear);
    } catch (e: any) {
      toast.error(errorMessage(e, t('obal.updateFailed')));
    } finally {
      setSaving(false);
    }
  };

  const handleInitialize = async () => {
    const parsed = Object.fromEntries(
      Object.entries(limits).map(([k, v]) => [k, Number(v)])
    );
    if (Object.values(parsed).some((n) => Number.isNaN(n) || n < 0)) {
      toast.error(t('obal.badLimits'));
      return;
    }
    if (!initFrom || !initUntil) return toast.error(t('obal.pickDates'));
    if (initUntil < initFrom) return toast.error(t('obal.untilBeforeFrom'));
    setInitializing(true);
    try {
      await initializeOvertimeBalance({
        startDate: initFrom,
        endDate: initUntil,
        limitsByJobType: parsed
      });
      toast.success(t('obal.generated'));
      setInitModalOpen(false);
      fetchData(selectedMonth, selectedYear);
    } catch (e: any) {
      toast.error(errorMessage(e, t('obal.initFailed')));
    } finally {
      setInitializing(false);
    }
  };

  const [deletingMonth, setDeletingMonth] = useState(false);
  const handleDeleteMonth = async () => {
    const label = monthLabel(initMonth, initYear);
    if (!(await confirmAction(t('obal.deleteConfirm', { month: label }))))
      return;
    setDeletingMonth(true);
    try {
      await deleteOvertimeMonth(initYear, initMonth);
      toast.success(t('obal.deletedMonth', { month: label }));
      setInitModalOpen(false);
      fetchData(selectedMonth, selectedYear);
    } catch (e: any) {
      toast.error(errorMessage(e, t('obal.deleteFailed')));
    } finally {
      setDeletingMonth(false);
    }
  };

  const displayName = (row: OvertimeBalanceRecord) =>
    (row as any).fullName || row.loginId || '-';
  const displayLimit = (row: OvertimeBalanceRecord) =>
    row.monthlyLimitHours != null ? String(row.monthlyLimitHours) : '-';
  const displayUsed = (row: OvertimeBalanceRecord) =>
    row.hoursUsedFormatted ??
    (row.hoursUsed != null ? String(row.hoursUsed) : '-');
  const displayRemaining = (row: OvertimeBalanceRecord) =>
    row.remainingHoursFormatted ??
    (row.remainingHours != null ? String(row.remainingHours) : '-');
  /** stable row key: the person, plus the period (a person can have one record per period) */
  const rowKey = (row: OvertimeBalanceRecord) =>
    `${row.id ?? row.loginId ?? row.userId ?? row.fullName ?? ''}|${
      row.validFrom ?? ''
    }`;

  const columns: Column<OvertimeBalanceRecord>[] = [
    {
      key: 'name',
      header: t('obal.colName'),
      phone: 'title',
      cell: (row) => (
        <span className="font-medium text-foreground">{displayName(row)}</span>
      )
    },
    {
      key: 'jobType',
      header: t('obal.colJobType'),
      cell: (row) => jobTypeName((row as any).jobType)
    },
    {
      key: 'period',
      header: t('obal.colPeriod'),
      cell: (row) => (
        <span className="inline-flex flex-wrap items-center gap-2">
          <span className="whitespace-nowrap tabular-nums">
            {fmtDay(row.validFrom)} – {fmtDay(row.validUntil)}
          </span>
          {row.validUntil && row.validUntil < today && (
            <Badge tone="neutral">{t('obal.ended')}</Badge>
          )}
        </span>
      )
    },
    {
      key: 'limit',
      header: t('obal.colLimit'),
      className: 'text-right tabular-nums',
      cell: (row) => displayLimit(row)
    },
    {
      key: 'used',
      header: t('obal.colUsed'),
      className: 'text-right tabular-nums',
      cell: (row) => displayUsed(row)
    },
    {
      key: 'remaining',
      header: t('obal.colRemaining'),
      className: 'text-right tabular-nums font-medium text-foreground',
      cell: (row) => displayRemaining(row)
    }
  ];

  return (
    <div className="w-full space-y-4 pt-2">
      {canManage && missing.length > 0 && (
        <Banner
          tone="warning"
          action={
            <Button
              size="sm"
              variant="secondary"
              loading={adding}
              onClick={addMissing}
            >
              {missing.length === 1 ? t('obal.addOne') : t('obal.addThem')}
            </Button>
          }
        >
          {missing.length === 1
            ? t('obal.missingOne', { name: missing[0] })
            : t('obal.missing', {
                names: missing.slice(0, 3).join(', '),
                n: missing.length,
                more:
                  missing.length > 3
                    ? t('obal.andMore', { n: missing.length - 3 })
                    : ''
              })}
        </Banner>
      )}

      <ResponsiveList
        rows={paginatedList}
        columns={columns}
        rowKey={rowKey}
        loading={loading}
        error={loadError}
        onRetry={() => fetchData(selectedMonth, selectedYear)}
        empty={t('obal.empty')}
        emptyHint={canManage ? t('obal.emptyHint') : undefined}
        emptyIcon={<Timer1 size={40} color="currentColor" />}
        pageSize={1000}
        actions={[
          {
            label: t('obal.edit'),
            ariaLabel: (row) => t('obal.editAria', { name: displayName(row) }),
            onPress: openEdit
          }
        ]}
      />

      {!loading && !loadError && filteredList.length > 0 && (
        <Pagination
          page={page}
          pages={pages}
          rowsPerPage={rowsPerPage}
          totalRecords={filteredList.length}
          setPage={setPage}
          onRowsPerPageChange={handleRowsPerPageChange}
        />
      )}

      {/* Generate (initialize) dialog */}
      <Modal
        isOpen={initModalOpen}
        onOpenChange={setInitModalOpen}
        size="md"
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="text-lg font-semibold">
            {t('obal.generateTitle')}
          </ModalHeader>
          <ModalBody>
            <div className="flex flex-col gap-4">
              <p className="text-sm text-secondary-fg">
                {t('obal.periodHint')}
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  type="date"
                  variant="bordered"
                  labelPlacement="outside"
                  label={t('obal.startDate')}
                  value={initFrom}
                  onValueChange={setInitFrom}
                />
                <Input
                  type="date"
                  variant="bordered"
                  labelPlacement="outside"
                  label={t('obal.endDate')}
                  value={initUntil}
                  min={initFrom}
                  onValueChange={setInitUntil}
                />
              </div>
              <fieldset className="space-y-4">
                <legend className="mb-2 text-xs font-medium text-muted-foreground">
                  {t('obal.limitPerMonth')}
                </legend>
                {jobTypes.map((j) => (
                  <Input
                    key={j.code}
                    type="number"
                    label={j.name}
                    variant="bordered"
                    labelPlacement="outside"
                    value={limits[j.code] ?? ''}
                    onValueChange={(v) =>
                      setLimits((l) => ({ ...l, [j.code]: v }))
                    }
                    min={0}
                    endContent={
                      <span className="text-xs text-muted-foreground">
                        {t('obal.hourUnit')}
                      </span>
                    }
                  />
                ))}
              </fieldset>
              <p className="rounded-lg bg-neutral-soft px-3 py-2 text-xs text-neutral-text">
                {t('obal.lawNote')}
              </p>
            </div>
          </ModalBody>
          <ModalFooter className="flex-wrap">
            <Button
              variant="danger-outline"
              className="sm:mr-auto"
              loading={deletingMonth}
              onClick={handleDeleteMonth}
            >
              {t('obal.deleteMonth', {
                month: monthLabel(selectedMonth, selectedYear)
              })}
            </Button>
            <Button variant="secondary" onClick={() => setInitModalOpen(false)}>
              {t('obal.cancel')}
            </Button>
            <Button loading={initializing} onClick={handleInitialize}>
              {t('obal.generate')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Edit limit dialog */}
      <Modal
        isOpen={editModalOpen}
        onOpenChange={setEditModalOpen}
        size="sm"
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="text-lg font-semibold">
            {t('obal.editTitle')}
          </ModalHeader>
          <ModalBody>
            {editRow && (
              <>
                <p className="text-sm font-medium text-foreground">
                  {displayName(editRow)}
                  {editRow.departmentName ? (
                    <span className="font-normal text-muted-foreground">
                      {' · '}
                      {editRow.departmentName}
                    </span>
                  ) : null}
                </p>
                <Input
                  type="number"
                  label={t('obal.limitHours')}
                  variant="bordered"
                  labelPlacement="outside"
                  value={editLimitHours}
                  onValueChange={setEditLimitHours}
                  min={0}
                />
              </>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" onClick={() => setEditModalOpen(false)}>
              {t('obal.cancel')}
            </Button>
            <Button loading={saving} onClick={handleSaveEdit}>
              {t('obal.save')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
