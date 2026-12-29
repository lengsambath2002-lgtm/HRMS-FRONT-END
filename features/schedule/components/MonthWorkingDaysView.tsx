'use client';

import React, { useEffect, useState } from 'react';
import {
  Input,
  Select,
  SelectItem,
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalFooter
} from '@nextui-org/react';
import { CalendarTick } from 'iconsax-react';
import { Pagination } from '@/components/pagination/Pagination';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import toast from 'react-hot-toast';
import {
  getMonthWorkingDaysByYear,
  setMonthWorkingDays,
  deleteMonthWorkingDays,
  type MonthWorkingDaysRecord,
  setMonthWorkingDaysBatch
} from '@/features/schedule/api/monthWorkingDays';
import { showToast } from '@/features/leave/api/leaveManage';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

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

/**
 * Working days per month (payroll divisor). A list (table on desktop, cards on phones) with
 * Edit / Delete per month, an Add/Edit dialog and a delete confirmation. All text is in setxMwd.*.
 */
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
      showToast(e?.message || t('setxMwd.loadFailed'));
      setList([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchByYear(selectedYear);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      showToast(t('setxMwd.rangeError'));
      return;
    }
    if (!editingRecord && !modalMonths.length) {
      toast.error(t('setxMwd.pickMonth'));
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
        toast.success(t('setxMwd.updated'));
      }

      // CREATE (multiple months)
      else {
        const monthsPayload = modalMonths.map((month) => ({
          month,
          workingDays: modalWorkingDays
        }));
        await setMonthWorkingDaysBatch(modalYear, monthsPayload);
        toast.success(t('setxMwd.added'));
      }
      closeAddEditModal();
      fetchByYear(selectedYear);
    } catch (e: any) {
      toast.error(e?.message || t('setxMwd.saveFailed'));
    } finally {
      setSaving(false);
    }
  };
  const handleDelete = async (record: MonthWorkingDaysRecord) => {
    try {
      await deleteMonthWorkingDays(record.year, record.month);
      toast.success(t('setxMwd.removed'));
      fetchByYear(selectedYear);
      setRecordToDelete(null);
    } catch (e: any) {
      toast.error(e?.message || t('setxMwd.deleteFailed'));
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
    MONTHS.includes(monthNum)
      ? t(`setxMwd.m${monthNum}`)
      : t('setxMwd.monthN', { n: monthNum });
  const monthYear = (r: MonthWorkingDaysRecord) =>
    `${monthName(r.month)} ${r.year}`;

  const columns: Column<MonthWorkingDaysRecord>[] = [
    {
      key: 'month',
      header: t('setxMwd.month'),
      cell: (r) => <span className="font-medium">{monthName(r.month)}</span>,
      phone: 'title'
    },
    {
      key: 'year',
      header: t('setxMwd.year'),
      cell: (r) => <span className="tabular-nums">{r.year}</span>
    },
    {
      key: 'days',
      header: t('setxMwd.workingDays'),
      cell: (r) => (
        <Badge tone="brand" nowrap>
          <span className="tabular-nums">
            {t('setxMwd.days', { n: r.workingDays })}
          </span>
        </Badge>
      ),
      phone: 'aside'
    }
  ];

  return (
    <div className="w-full space-y-4">
      <ResponsiveList
        rows={paginatedList}
        columns={columns}
        rowKey={(r) => `${r.year}-${r.month}`}
        loading={loading}
        pageSize={rowsPerPage}
        empty={t('setxMwd.empty')}
        emptyHint={t('setxMwd.emptyHint')}
        emptyIcon={
          <CalendarTick size={40} color="currentColor" variant="Linear" />
        }
        actions={[
          {
            label: t('common.edit'),
            ariaLabel: (r) => `${t('common.edit')}: ${monthYear(r)}`,
            onPress: (r) => openAddEditModal('edit', r)
          },
          {
            label: t('common.delete'),
            ariaLabel: (r) => `${t('common.delete')}: ${monthYear(r)}`,
            danger: true,
            onPress: (r) => setRecordToDelete(r)
          }
        ]}
      />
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
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="text-lg font-semibold">
            {t('setxMwd.title')}
          </ModalHeader>
          <ModalBody className="gap-4 py-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label={t('setxMwd.year')}
                labelPlacement="outside"
                placeholder={t('setxMwd.selectYear')}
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
                label={t('setxMwd.month')}
                labelPlacement="outside"
                placeholder={t('setxMwd.selectMonths')}
                selectionMode={editingRecord ? 'single' : 'multiple'}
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
                {MONTHS.map((m) => (
                  <SelectItem key={String(m)} textValue={monthName(m)}>
                    {monthName(m)}
                  </SelectItem>
                ))}
              </Select>
            </div>
            <Input
              type="number"
              label={t('setxMwd.workingDays')}
              labelPlacement="outside"
              description={t('setxMwd.workingDaysHelp')}
              min={1}
              max={31}
              value={String(modalWorkingDays)}
              onValueChange={(v) => setModalWorkingDays(Number(v) || 22)}
              variant="bordered"
            />
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" onClick={closeAddEditModal}>
              {t('common.cancel')}
            </Button>
            <Button loading={saving} onClick={handleSaveAddEdit}>
              {t('common.save')}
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
        size="sm"
        placement="auto"
      >
        <ModalContent>
          <ModalHeader className="text-lg font-semibold">
            {t('setxMwd.deleteTitle')}
          </ModalHeader>
          <ModalBody className="py-2">
            {recordToDelete && (
              <p className="text-sm text-secondary-fg">
                {t('setxMwd.deleteBody', { month: monthYear(recordToDelete) })}
              </p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" onClick={() => setRecordToDelete(null)}>
              {t('common.cancel')}
            </Button>
            <Button variant="danger" loading={deleting} onClick={confirmDelete}>
              {t('common.delete')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
