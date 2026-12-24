'use client';
import { confirmAction } from '@/components/ui/confirm';

import React, { useEffect, useState, useMemo } from 'react';
import {
  Button,
  Input,
  Select,
  SelectItem,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter
} from '@nextui-org/react';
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
import Image from 'next/image';
import { EditIcon, Loader2 } from 'lucide-react';
import { ListSkeleton } from '@/components/ui/skeletons';

const MONTH_NAMES_FOR_DELETE = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

const no_data = require('@/public/no_data.svg').default;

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
  const { t } = useI18n();
  const now = new Date();
  const [internalMonth, setInternalMonth] = useState(now.getMonth() + 1);
  const [internalYear, setInternalYear] = useState(now.getFullYear());
  const selectedMonth = selectedMonthProp ?? internalMonth;
  const setSelectedMonth = onMonthChange ?? setInternalMonth;
  const selectedYear = selectedYearProp ?? internalYear;
  const setSelectedYear = onYearChange ?? setInternalYear;

  const [list, setList] = useState<OvertimeBalanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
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
  const fmtDay = (d?: string) =>
    d
      ? new Date(d + 'T00:00:00').toLocaleDateString(undefined, {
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
    try {
      const raw = await getAllUsersOvertimeBalances(month, year);
      const data = normalizePayload(raw);
      setList(Array.isArray(data) ? data : []);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to load overtime balances');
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
      toast.error('User id not found');
      return;
    }
    const hours = Number(editLimitHours);
    if (Number.isNaN(hours) || hours < 0) {
      toast.error('Enter a valid monthly limit (hours)');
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
      toast.error(e?.message || 'Failed to update');
    } finally {
      setSaving(false);
    }
  };

  const handleInitialize = async () => {
    const parsed = Object.fromEntries(
      Object.entries(limits).map(([k, v]) => [k, Number(v)])
    );
    if (Object.values(parsed).some((n) => Number.isNaN(n) || n < 0)) {
      toast.error('Enter a valid number of hours for every job type');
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
      toast.error(errorMessage(e, 'Failed to initialize'));
    } finally {
      setInitializing(false);
    }
  };

  const [deletingMonth, setDeletingMonth] = useState(false);
  const handleDeleteMonth = async () => {
    const label = `${MONTH_NAMES_FOR_DELETE[initMonth - 1]} ${initYear}`;
    if (
      !(await confirmAction(
        `Delete every overtime balance for ${label}? Overtime requests stay.`
      ))
    )
      return;
    setDeletingMonth(true);
    try {
      await deleteOvertimeMonth(initYear, initMonth);
      toast.success(`Overtime balances for ${label} deleted.`);
      setInitModalOpen(false);
      fetchData(selectedMonth, selectedYear);
    } catch (e: any) {
      toast.error(errorMessage(e, 'Could not delete'));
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

  return (
    <div className="w-full space-y-4 pt-2">
      {/* <div className="flex flex-wrap items-center gap-4">
        <Input
          aria-label="Search"
          className="max-w-[200px]"
          size="sm"
          variant="bordered"
          placeholder="Search name, department..."
          value={search}
          onValueChange={setSearch}
        />
      </div> */}

      {canManage && missing.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>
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
          </span>
          <Button
            size="sm"
            color="warning"
            variant="flat"
            isLoading={adding}
            onPress={addMissing}
          >
            {missing.length === 1 ? t('obal.addOne') : t('obal.addThem')}
          </Button>
        </div>
      )}
      <div className="custom-scroll sticky-header-table rounded-lg border shadow-sm">
        {loading ? (
          <ListSkeleton rows={6} columns={7} bare />
        ) : (
          <Table
            aria-label="Overtime balances"
            removeWrapper
            isHeaderSticky
            classNames={{
              th: 'first:px-3 first:rounded-none last:rounded-none px-0 text-start py-0.5 h-8 text-[12px] text-start bg-table-header dark:text-white',
              thead: '[&>tr]:first:rounded-none [&>tr]:first:shadow-none',
              td: 'first:px-3 px-0 text-start'
            }}
          >
            <TableHeader>
              <TableColumn>NAME</TableColumn>
              <TableColumn>JOB TYPE</TableColumn>
              <TableColumn>PERIOD</TableColumn>
              <TableColumn>MONTHLY LIMIT</TableColumn>
              <TableColumn>USED</TableColumn>
              <TableColumn>REMAINING</TableColumn>
              <TableColumn align="end">ACTIONS</TableColumn>
            </TableHeader>
            <TableBody
              emptyContent={
                <div className="my-24 flex flex-col items-center justify-center">
                  <Image width={150} height={150} alt="No data" src={no_data} />
                  <p className="mt-2">
                    No overtime balance data for this month/year.
                  </p>
                </div>
              }
              items={paginatedList}
            >
              {(row) => (
                <TableRow
                  key={
                    row.loginId ?? row.userId ?? row.fullName ?? Math.random()
                  }
                >
                  <TableCell>{displayName(row)}</TableCell>
                  <TableCell>{jobTypeName((row as any).jobType)}</TableCell>
                  <TableCell>
                    <span className="whitespace-nowrap text-sm">
                      {fmtDay(row.validFrom)} – {fmtDay(row.validUntil)}
                    </span>
                    {row.validUntil && row.validUntil < today && (
                      <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-500">
                        {t('obal.ended')}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{displayLimit(row)}</TableCell>
                  <TableCell>{displayUsed(row)}</TableCell>
                  <TableCell>{displayRemaining(row)}</TableCell>
                  <TableCell align="right">
                    <Button
                      size="sm"
                      variant="flat"
                      className="h-7 bg-white dark:bg-transparent"
                      onPress={() => openEdit(row)}
                      aria-label={`${t('common.edit')}: ${displayName(row)}`}
                    >
                      <EditIcon className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </div>

      {filteredList.length > 0 && (
        <Pagination
          page={page}
          pages={pages}
          rowsPerPage={rowsPerPage}
          totalRecords={filteredList.length}
          setPage={setPage}
          onRowsPerPageChange={handleRowsPerPageChange}
        />
      )}

      {/* Initialize modal */}
      <Modal isOpen={initModalOpen} onOpenChange={setInitModalOpen} size="sm">
        <ModalContent>
          <ModalHeader>{t('obal.generateTitle')}</ModalHeader>
          <ModalBody>
            <div className="flex flex-col gap-4">
              <p className="text-sm text-gray-600">{t('obal.periodHint')}</p>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  type="date"
                  size="sm"
                  variant="bordered"
                  label={t('obal.startDate')}
                  value={initFrom}
                  onValueChange={setInitFrom}
                />
                <Input
                  type="date"
                  size="sm"
                  variant="bordered"
                  label={t('obal.endDate')}
                  value={initUntil}
                  min={initFrom}
                  onValueChange={setInitUntil}
                />
              </div>
              <p className="text-xs font-medium text-gray-500">
                {t('obal.limitPerMonth')}
              </p>
              {jobTypes.map((j) => (
                <Input
                  key={j.code}
                  type="number"
                  label={j.name}
                  size="sm"
                  variant="bordered"
                  value={limits[j.code] ?? ''}
                  onValueChange={(v) =>
                    setLimits((l) => ({ ...l, [j.code]: v }))
                  }
                  min={0}
                  endContent={<span className="text-xs text-gray-400">h</span>}
                />
              ))}
              <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">
                {t('obal.lawNote')}
              </p>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button
              color="danger"
              variant="flat"
              className="mr-auto h-8 rounded-lg"
              isLoading={deletingMonth}
              onPress={handleDeleteMonth}
            >
              {t('obal.deleteMonth', {
                month: `${
                  MONTH_NAMES_FOR_DELETE[selectedMonth - 1]
                } ${selectedYear}`
              })}
            </Button>
            <Button
              variant="light"
              onPress={() => setInitModalOpen(false)}
              className="h-8 rounded-lg border"
            >
              Cancel
            </Button>
            <Button
              color="primary"
              className="h-8 rounded-lg bg-[#596AF4] text-white"
              onPress={handleInitialize}
            >
              {initializing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                t('obal.generate')
              )}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Edit limit modal */}
      <Modal isOpen={editModalOpen} onOpenChange={setEditModalOpen} size="sm">
        <ModalContent>
          <ModalHeader className="py-3">Update overtime balance</ModalHeader>
          <ModalBody>
            {editRow && (
              <>
                <p className="text-sm font-medium">
                  {displayName(editRow)}
                  {editRow.departmentName ? ` · ${editRow.departmentName}` : ''}
                </p>
                <Input
                  type="number"
                  label="Monthly limit (hours)"
                  size="sm"
                  variant="bordered"
                  value={editLimitHours}
                  onValueChange={setEditLimitHours}
                  min={0}
                />
              </>
            )}
          </ModalBody>
          <ModalFooter className="py-3">
            <Button
              variant="light"
              onPress={() => setEditModalOpen(false)}
              className="h-8 rounded-lg border"
            >
              Cancel
            </Button>
            <Button
              color="primary"
              className="h-8 rounded-lg bg-[#596AF4] text-white"
              onPress={handleSaveEdit}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save'}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
