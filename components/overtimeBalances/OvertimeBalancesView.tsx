'use client';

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
import toast from 'react-hot-toast';
import {
  getAllUsersOvertimeBalances,
  updateOvertimeBalance,
  initializeOvertimeBalance
} from '@/backend/overtimeBalances';
import Image from 'next/image';
import { EditIcon, Loader2 } from 'lucide-react';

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
  bizplayId?: string;
  userId?: string;
  fullName?: string;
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
  const [initMonth, setInitMonth] = useState(now.getMonth() + 1);
  const [initYear, setInitYear] = useState(now.getFullYear());
  const [swLimit, setSwLimit] = useState<string>('40');
  const [nonSwLimit, setNonSwLimit] = useState<string>('40');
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

  useEffect(() => {
    fetchData(selectedMonth, selectedYear);
  }, [selectedMonth, selectedYear]);

  const filteredList = useMemo(() => {
    if (!search.trim()) return list;
    const q = search.toLowerCase();
    return list.filter(
      (row) =>
        (row.fullName ?? row.subordinateName ?? '').toLowerCase().includes(q) ||
        (row.departmentName ?? '').toLowerCase().includes(q) ||
        (row.bizplayId ?? row.userId ?? '').toLowerCase().includes(q)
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
    const bizplayId = editRow.bizplayId ?? editRow.userId;
    if (!bizplayId) {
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
      const response = await updateOvertimeBalance(bizplayId, {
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
    const sw = Number(swLimit);
    const nonSw = Number(nonSwLimit);
    if (Number.isNaN(sw) || sw < 0 || Number.isNaN(nonSw) || nonSw < 0) {
      toast.error('Enter valid hours for SW and Non-SW limits');
      return;
    }
    setInitializing(true);
    try {
      await initializeOvertimeBalance({
        year: initYear,
        month: initMonth,
        swMonthlyLimitHours: sw,
        nonSwMonthlyLimitHours: nonSw
      });
      toast.success('Overtime balance initialized');
      setInitModalOpen(false);
      fetchData(selectedMonth, selectedYear);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to initialize');
    } finally {
      setInitializing(false);
    }
  };

  const displayName = (row: OvertimeBalanceRecord) => row.bizplayId ?? '-';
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

      <div className="custom-scroll sticky-header-table rounded-lg border shadow-sm">
        {loading ? (
          <div className="flex justify-center py-12">
            <div
              className="h-6 w-6 animate-spin rounded-full border-b-2 border-blue-600"
              aria-hidden
            />
          </div>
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
                    row.bizplayId ?? row.userId ?? row.fullName ?? Math.random()
                  }
                >
                  <TableCell>{displayName(row)}</TableCell>
                  <TableCell>{displayLimit(row)}</TableCell>
                  <TableCell>{displayUsed(row)}</TableCell>
                  <TableCell>{displayRemaining(row)}</TableCell>
                  <TableCell align="right">
                    <Button
                      size="sm"
                      variant="flat"
                      className="h-7 bg-white dark:bg-transparent"
                      onPress={() => openEdit(row)}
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
          <ModalHeader>Initialize Overtime Balance</ModalHeader>
          <ModalBody>
            <div className="flex flex-col gap-4">
              <Select
                label="Month"
                size="sm"
                selectedKeys={new Set([String(initMonth)])}
                onSelectionChange={(keys) => {
                  const k = Array.from(keys)[0];
                  if (k) setInitMonth(Number(k));
                }}
                variant="bordered"
              >
                {MONTH_NAMES.map((name, i) => (
                  <SelectItem key={String(i + 1)} textValue={name}>
                    <p className="text-sm font-medium">{name}</p>
                  </SelectItem>
                ))}
              </Select>
              <Select
                label="Year"
                size="sm"
                selectedKeys={new Set([String(initYear)])}
                onSelectionChange={(keys) => {
                  const k = Array.from(keys)[0];
                  if (k) setInitYear(Number(k));
                }}
                variant="bordered"
              >
                {YEARS.map((y) => (
                  <SelectItem key={String(y)} textValue={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </Select>
              <Input
                type="number"
                label="SW monthly limit (hours)"
                size="sm"
                variant="bordered"
                value={swLimit}
                onValueChange={setSwLimit}
                min={0}
              />
              <Input
                type="number"
                label="Non-SW monthly limit (hours)"
                size="sm"
                variant="bordered"
                value={nonSwLimit}
                onValueChange={setNonSwLimit}
                min={0}
              />
            </div>
          </ModalBody>
          <ModalFooter>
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
                'Initialize'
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
