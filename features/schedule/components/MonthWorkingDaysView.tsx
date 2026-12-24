'use client';

import React, { useEffect, useState } from 'react';
import {
  Button,
  Card,
  CardBody,
  Input,
  Select,
  SelectItem,
  Table,
  TableHeader,
  TableColumn,
  TableBody,
  TableRow,
  TableCell,
  Chip,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter,
  Dropdown,
  DropdownTrigger,
  DropdownMenu,
  DropdownItem
} from '@nextui-org/react';
import { Pagination } from '@/components/pagination/Pagination';
import { Lightbulb, Save, Trash2 } from 'lucide-react';
import { ListSkeleton } from '@/components/ui/skeletons';
import Image from 'next/image';
import toast from 'react-hot-toast';
import {
  getMonthWorkingDaysByYear,
  setMonthWorkingDays,
  deleteMonthWorkingDays,
  type MonthWorkingDaysRecord,
  setMonthWorkingDaysBatch
} from '@/features/schedule/api/monthWorkingDays';
import { showToast } from '@/features/leave/api/leaveManage';
import { VerticalDotsIcon } from '@/components/tables/table/VerticalDotsIcon';
import { useI18n } from '@/lib/i18n/LanguageProvider';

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

const WORKING_DAYS_YEARS = ((): number[] => {
  const currentYear = new Date().getFullYear();
  const years: number[] = [];
  for (let y = currentYear + 2; y >= 2020; y--) years.push(y);
  return years;
})();

export interface MonthWorkingDaysViewProps {
  /** Year for filter (controlled from parent when provided) */
  selectedYear?: number;
  /** Called when year changes (parent controls filter in client) */
  onYearChange?: (year: number) => void;
  /** Add modal open state (controlled from parent when provided) */
  addModalOpen?: boolean;
  /** Called when add modal open state changes */
  onAddModalOpenChange?: (open: boolean) => void;
}

export default function MonthWorkingDaysView({
  selectedYear: selectedYearProp,
  onYearChange,
  addModalOpen: addModalOpenProp,
  onAddModalOpenChange
}: MonthWorkingDaysViewProps = {}) {
  const { t } = useI18n();
  const [internalYear, setInternalYear] = useState<number>(
    new Date().getFullYear()
  );
  const [internalAddModalOpen, setInternalAddModalOpen] = useState(false);
  const selectedYear = selectedYearProp ?? internalYear;
  const setSelectedYear = onYearChange ?? setInternalYear;
  const addModalOpen = addModalOpenProp ?? internalAddModalOpen;
  const setAddModalOpen = (open: boolean) => {
    if (onAddModalOpenChange) onAddModalOpenChange(open);
    else setInternalAddModalOpen(open);
  };
  const [list, setList] = useState<MonthWorkingDaysRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingRecord, setEditingRecord] =
    useState<MonthWorkingDaysRecord | null>(null);
  const [recordToDelete, setRecordToDelete] =
    useState<MonthWorkingDaysRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Pagination
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const pages = Math.max(1, Math.ceil(list.length / rowsPerPage));
  const paginatedList = list.slice(
    (page - 1) * rowsPerPage,
    page * rowsPerPage
  );
  const handleRowsPerPageChange = (rows: number) => {
    setRowsPerPage(rows);
    setPage(1);
  };

  // Single Add/Edit modal form state
  const [modalYear, setModalYear] = useState<number>(new Date().getFullYear());
  const [modalMonths, setModalMonths] = useState<number[]>([1]);
  const [modalWorkingDays, setModalWorkingDays] = useState<number>(22);

  const fetchByYear = async (year: number) => {
    setLoading(true);
    try {
      const res = await getMonthWorkingDaysByYear(year);
      const raw = (res as any)?.data ?? res;
      const data = Array.isArray(raw) ? raw : raw?.payload ?? raw?.data ?? [];
      setList(Array.isArray(data) ? data : []);
    } catch (e: any) {
      showToast(e?.message || 'Failed to load working days');
      setList([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchByYear(selectedYear);
  }, [selectedYear]);

  useEffect(() => {
    setPage(1);
  }, [selectedYear, list.length]);

  // When parent opens Add modal, sync form to current year
  useEffect(() => {
    if (addModalOpen && !editingRecord) {
      setModalYear(selectedYear);
      setModalMonths([]);
      setModalWorkingDays(22);
    }
  }, [addModalOpen, editingRecord, selectedYear]);

  const isAddEditModalOpen = addModalOpen || editModalOpen;
  const closeAddEditModal = () => {
    setAddModalOpen(false);
    setEditModalOpen(false);
    setEditingRecord(null);
    setModalYear(selectedYear);
    setModalMonths([1]);
    setModalWorkingDays(22);
  };

  const openAddEditModal = (
    mode: 'add' | 'edit',
    record?: MonthWorkingDaysRecord | null
  ) => {
    if (mode === 'edit' && record) {
      setEditingRecord(record);
      setModalYear(record.year);
      setModalMonths([record.month]);
      setModalWorkingDays(record.workingDays);
      setEditModalOpen(true);
    } else {
      setEditingRecord(null);
      setModalYear(selectedYear);
      setModalMonths([]);
      setModalWorkingDays(22);
      setAddModalOpen(true);
    }
  };

  const handleSaveAddEdit = async () => {
    if (modalWorkingDays < 1 || modalWorkingDays > 31) {
      showToast('Working days must be between 1 and 31');
      return;
    }
    if (!editingRecord && !modalMonths.length) {
      toast.error('Please select at least one month');
      return;
    }
    setSaving(true);
    try {
      // UPDATE (single month)
      if (editingRecord) {
        await setMonthWorkingDays(
          editingRecord.year,
          editingRecord.month,
          modalWorkingDays
        );
        toast.success('Configuration updated');
      }

      // CREATE (multiple months)
      else {
        const monthsPayload = modalMonths.map((month) => ({
          month,
          workingDays: modalWorkingDays
        }));
        await setMonthWorkingDaysBatch(modalYear, monthsPayload);
        toast.success('Entries added');
      }
      closeAddEditModal();
      fetchByYear(selectedYear);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };
  const handleDelete = async (record: MonthWorkingDaysRecord) => {
    try {
      await deleteMonthWorkingDays(record.year, record.month);
      toast.success('Removed (default 22 will apply)');
      fetchByYear(selectedYear);
      setRecordToDelete(null);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to delete');
    } finally {
      setDeleting(false);
    }
  };

  const confirmDelete = async () => {
    if (!recordToDelete) return;
    setDeleting(true);
    await handleDelete(recordToDelete);
  };

  const monthName = (monthNum: number) =>
    MONTH_NAMES[monthNum - 1] || `Month ${monthNum}`;

  return (
    <div className="w-full space-y-6 pt-2">
      <div className="custom-scroll sticky-header-table rounded-lg border shadow-sm">
        {loading ? (
          <ListSkeleton rows={6} columns={4} bare />
        ) : (
          <Table
            aria-label="Month working days"
            removeWrapper
            isHeaderSticky
            classNames={{
              th: 'first:px-3 first:rounded-none last:rounded-none px-0 text-start py-0.5 h-8 text-[12px] text-start bg-table-header',
              thead: '[&>tr]:first:rounded-none [&>tr]:first:shadow-none',
              td: 'first:px-3 px-0 text-start'
            }}
          >
            <TableHeader>
              <TableColumn>YEAR</TableColumn>
              <TableColumn>MONTH</TableColumn>
              <TableColumn>WORKING DAYS</TableColumn>
              <TableColumn align="end">ACTIONS</TableColumn>
            </TableHeader>
            <TableBody
              emptyContent={
                <div className="my-24 flex flex-col items-center justify-center">
                  <Image
                    width={150}
                    height={150}
                    alt="No Record"
                    src={no_data}
                  />
                  <p className="mt-2">
                    No entries for this year. Add an entry to set working days
                    per month.
                  </p>
                </div>
              }
              items={paginatedList}
            >
              {(row) => (
                <TableRow key={`${row.year}-${row.month}`}>
                  <TableCell>{row.year}</TableCell>
                  <TableCell>
                    <span className="inline-flex items-center gap-2">
                      {monthName(row.month)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="sm"
                      variant="flat"
                      color="primary"
                      className="h-6 rounded-lg bg-blue-100 text-blue-600"
                    >
                      {row.workingDays} Days
                    </Chip>
                  </TableCell>
                  <TableCell align="right">
                    <Dropdown className="w-[120px] min-w-[120px] rounded-lg">
                      <DropdownTrigger>
                        <Button
                          isIconOnly
                          radius="full"
                          size="sm"
                          variant="light"
                          aria-label={`${t('list.moreActions')}: ${monthName(
                            row.month
                          )} ${row.year}`}
                        >
                          <VerticalDotsIcon className="size-4" />
                        </Button>
                      </DropdownTrigger>
                      <DropdownMenu
                        aria-label="Row actions"
                        onAction={(key) => {
                          if (key === 'edit') openAddEditModal('edit', row);
                          if (key === 'delete') setRecordToDelete(row);
                        }}
                      >
                        <DropdownItem key="edit">Edit</DropdownItem>
                        <DropdownItem
                          key="delete"
                          className="text-danger"
                          color="danger"
                        >
                          Delete
                        </DropdownItem>
                      </DropdownMenu>
                    </Dropdown>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        )}
      </div>
      {list.length > 0 && (
        <Pagination
          page={page}
          pages={pages}
          rowsPerPage={rowsPerPage}
          totalRecords={list.length}
          setPage={setPage}
          onRowsPerPageChange={handleRowsPerPageChange}
        />
      )}

      {/* Add/Edit Working Days Modal */}
      <Modal
        isOpen={isAddEditModalOpen}
        onOpenChange={(open) => {
          if (!open) closeAddEditModal();
        }}
        placement="center"
        classNames={{
          base: 'rounded-lg',
          header: 'border-b border-default-200',
          body: 'py-6',
          footer: 'border-t border-default-200'
        }}
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <span className="text-xl font-semibold">Working Days</span>
          </ModalHeader>
          <ModalBody>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Select
                  label="Year"
                  placeholder="Select Year"
                  classNames={{ value: 'text-foreground' }}
                  selectedKeys={
                    modalYear != null ? new Set([String(modalYear)]) : new Set()
                  }
                  onSelectionChange={(keys) => {
                    const k = Array.from(keys)[0];
                    if (k) setModalYear(Number(k));
                  }}
                  variant="bordered"
                  isDisabled={!!editingRecord}
                >
                  {WORKING_DAYS_YEARS.map((y) => (
                    <SelectItem key={String(y)} textValue={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </Select>
                <Select
                  label="Month"
                  placeholder="Select Months"
                  selectionMode={editingRecord ? 'single' : 'multiple'}
                  classNames={{ value: 'text-foreground' }}
                  selectedKeys={new Set(modalMonths.map((m) => String(m)))}
                  onSelectionChange={(keys) => {
                    const nums = Array.from(keys)
                      .map((k) => Number(k))
                      .filter((n) => !Number.isNaN(n))
                      .sort((a, b) => a - b);
                    setModalMonths(nums);
                  }}
                  variant="bordered"
                  isDisabled={!!editingRecord}
                >
                  {MONTH_NAMES.map((name, i) => (
                    <SelectItem key={String(i + 1)} textValue={name}>
                      {name}
                    </SelectItem>
                  ))}
                </Select>
              </div>
              <Input
                type="number"
                label="Working Days"
                min={1}
                max={31}
                value={String(modalWorkingDays)}
                onValueChange={(v) => setModalWorkingDays(Number(v) || 22)}
                variant="bordered"
              />
            </div>
          </ModalBody>
          <ModalFooter className="gap-2">
            <Button
              variant="bordered"
              onPress={closeAddEditModal}
              className="h-8 rounded-lg border"
            >
              Cancel
            </Button>
            <Button
              color="primary"
              onPress={handleSaveAddEdit}
              className="h-8 rounded-lg bg-[#596AF4] text-white"
              startContent={!saving}
            >
              {saving ? (
                <div
                  className="h-4 w-4 animate-spin rounded-full border-b-2 border-blue-600"
                  aria-hidden
                />
              ) : (
                'Save'
              )}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Delete confirmation modal */}
      <Modal
        isOpen={!!recordToDelete}
        onOpenChange={(open) => {
          if (!open) setRecordToDelete(null);
        }}
        placement="center"
        classNames={{
          base: 'rounded-lg',
          header: 'border-b border-default-200',
          body: 'py-6',
          footer: 'border-t border-default-200'
        }}
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1 border-0">
            <span className="text-xl font-semibold">Delete Working Days</span>
          </ModalHeader>
          <ModalBody className="py-2">
            {recordToDelete && (
              <p className="">
                Are you sure you want to remove working days for{' '}
                <strong>
                  {monthName(recordToDelete.month)} {recordToDelete.year}
                </strong>
                ? The default (22 days) will apply for payroll if not set
                elsewhere.
              </p>
            )}
          </ModalBody>
          <ModalFooter className="gap-2 border-0">
            <Button
              variant="bordered"
              onPress={() => setRecordToDelete(null)}
              className="h-8 rounded-lg border"
            >
              Cancel
            </Button>
            <Button
              onPress={confirmDelete}
              className="h-8 rounded-lg bg-red-600 text-white"
              startContent={!deleting}
            >
              {deleting ? (
                <div
                  className="h-4 w-4 animate-spin rounded-full border-b-2 border-blue-600"
                  aria-hidden
                />
              ) : (
                'Delete'
              )}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
