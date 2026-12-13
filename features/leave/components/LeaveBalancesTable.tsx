'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Edit2 } from 'iconsax-react';
import ihttps from '@/lib/api/ihttp';
import { errorMessage } from '@/features/employees/api/management';
import {
  deleteLeaveBalanceByYear,
  initializeLeaveBalance,
  initializeLeavePeriod,
  updateLeaveBalance
} from '@/features/leave/api/leaveBalances';
import { PersonAvatar } from '@/features/org/components/common';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { ListSkeleton } from '@/components/ui/skeletons';

type Cell = {
  entitled: number | null;
  taken: number;
  available: number | null;
};
type Person = {
  id: number;
  name: string;
  loginId: string;
  employeeNo?: string | null;
  photo?: string | null;
  position?: string | null;
  unitName?: string | null;
  unitCode?: string | null;
  balances: Record<string, Cell>;
};
type Data = {
  year: number;
  types: { id: string; name: string }[];
  people: Person[];
  started: boolean;
  missing?: string[];
  validFrom?: string;
  validUntil?: string;
};

const fmt = (n: number | null | undefined) =>
  n == null ? '—' : Number.isInteger(n) ? String(n) : n.toFixed(1);

/** Everyone's balances for a year; columns are the leave types the company offers. HR edits a row's entitlements. */
export default function LeaveBalancesTable({
  year,
  search,
  unitCode,
  startOpen,
  setStartOpen
}: {
  year: number;
  search: string;
  unitCode: string;
  startOpen: boolean;
  setStartOpen: (o: boolean) => void;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<Data | null>(null);
  const [editing, setEditing] = useState<Person | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState<'start' | 'delete' | null>(null);
  // the period the days can be used in: start date and expiry date (inside the year shown)
  const [from, setFrom] = useState(`${year}-01-01`);
  const [until, setUntil] = useState(`${year}-12-31`);
  useEffect(() => {
    if (!startOpen) return;
    setFrom(data?.validFrom || `${year}-01-01`);
    setUntil(data?.validUntil || `${year}-12-31`);
  }, [startOpen, data, year]);
  const fmtDate = (d?: string) =>
    d
      ? new Date(d + 'T00:00:00').toLocaleDateString(undefined, {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        })
      : '';
  const expired =
    !!data?.validUntil &&
    data.validUntil < new Date().toISOString().slice(0, 10);

  const load = useCallback(() => {
    setData(null);
    ihttps
      .get(`/v1/leave-ops/balances?year=${year}`)
      .then((r) => setData(r.data.payload))
      .catch((e) => toast.error(errorMessage(e)));
  }, [year]);
  useEffect(load, [load]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.people || []).filter(
      (p) =>
        (!q ||
          [p.name, p.loginId, p.employeeNo, p.position, p.unitName].some(
            (v) => v?.toLowerCase().includes(q)
          )) &&
        (!unitCode || p.unitCode === unitCode)
    );
  }, [data, search, unitCode]);

  const openEdit = (p: Person) => {
    setEditing(p);
    setValues(
      Object.fromEntries(
        (data?.types || []).map((ty) => [
          ty.id,
          p.balances[ty.id]?.entitled == null
            ? ''
            : String(p.balances[ty.id].entitled)
        ])
      )
    );
  };
  const invalid = Object.values(values).some(
    (v) =>
      v.trim() !== '' && (isNaN(Number(v)) || Number(v) < 0 || Number(v) > 366)
  );

  const save = async () => {
    if (!editing) return;
    const changes = Object.fromEntries(
      Object.entries(values)
        .filter(
          ([id, v]) =>
            v.trim() !== '' && Number(v) !== editing.balances[id]?.entitled
        )
        .map(([id, v]) => [id, Number(v)])
    );
    if (!Object.keys(changes).length) return setEditing(null);
    setSaving(true);
    try {
      await updateLeaveBalance(editing.id, changes, year);
      toast.success(t('lbal.saved', { name: editing.name }));
      setEditing(null);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const generate = async () => {
    if (!from || !until) return toast.error(t('lbal.pickDates'));
    if (until < from) return toast.error(t('lbal.untilBeforeFrom'));
    setBusy('start');
    try {
      await initializeLeavePeriod(from, until);
      toast.success(
        t('lbal.generated', { from: fmtDate(from), until: fmtDate(until) })
      );
      setStartOpen(false);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  // adds only the people who have no balance yet (same period as everyone else)
  const start = async () => {
    setBusy('start');
    try {
      await initializeLeaveBalance(year);
      toast.success(t('lbal.started', { year }));
      setStartOpen(false);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const removeYear = async () => {
    if (!(await confirmAction(t('lbal.deleteConfirm', { year })))) return;
    setBusy('delete');
    try {
      await deleteLeaveBalanceByYear(year);
      toast.success(t('lbal.deleted', { year }));
      setStartOpen(false);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      {!data ? (
        <ListSkeleton rows={6} columns={6} />
      ) : (
        <div className="space-y-3">
          {!data.started && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
              <span>{t('lbal.notStarted', { year })}</span>
              <Button
                size="sm"
                color="warning"
                variant="flat"
                onPress={() => setStartOpen(true)}
              >
                {t('lbal.startYear', { year })}
              </Button>
            </div>
          )}
          {data.started && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-gray-300">
              <span>
                {t('lbal.period', {
                  from: fmtDate(data.validFrom),
                  until: fmtDate(data.validUntil)
                })}
              </span>
              {expired && (
                <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                  {t('lbal.expired')}
                </span>
              )}
            </div>
          )}
          {data.started && !!data.missing?.length && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
              <span>
                {data.missing.length === 1
                  ? t('lbal.missingOne', { name: data.missing[0], year })
                  : t('lbal.missing', {
                      names: data.missing.slice(0, 3).join(', '),
                      more:
                        data.missing.length > 3
                          ? t('obal.andMore', { n: data.missing.length - 3 })
                          : '',
                      year
                    })}
              </span>
              <Button
                size="sm"
                color="warning"
                variant="flat"
                isLoading={busy === 'start'}
                onPress={start}
              >
                {data.missing.length === 1
                  ? t('obal.addOne')
                  : t('obal.addThem')}
              </Button>
            </div>
          )}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-gray-800">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-gray-800/60 dark:text-gray-400">
                <tr>
                  <th className="sticky left-0 bg-slate-50 px-4 py-2.5 font-medium dark:bg-gray-800">
                    {t('lbal.employee')}
                  </th>
                  <th className="px-4 py-2.5 font-medium">{t('lbal.unit')}</th>
                  {data.types.map((ty) => (
                    <th
                      key={ty.id}
                      className="whitespace-nowrap px-3 py-2.5 text-center font-medium"
                    >
                      {ty.name}
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {!shown.length ? (
                  <tr>
                    <td
                      colSpan={data.types.length + 3}
                      className="py-12 text-center text-slate-400"
                    >
                      {t('lbal.empty')}
                    </td>
                  </tr>
                ) : (
                  shown.map((p) => (
                    <tr
                      key={p.id}
                      className="border-t border-slate-100 hover:bg-slate-50/60 dark:border-gray-800"
                    >
                      <td className="sticky left-0 bg-white px-4 py-2.5 dark:bg-gray-900">
                        <div className="flex items-center gap-2.5">
                          <PersonAvatar
                            name={p.name}
                            photo={p.photo}
                            size={30}
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900 dark:text-white">
                              {p.name}
                            </p>
                            <p className="truncate text-xs text-slate-500 dark:text-gray-400">
                              {p.position || p.loginId}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 dark:text-gray-300">
                        {p.unitName || '—'}
                      </td>
                      {data.types.map((ty) => {
                        const c = p.balances[ty.id];
                        return (
                          <td key={ty.id} className="px-3 py-2.5 text-center">
                            {c?.entitled == null ? (
                              <span className="text-slate-300 dark:text-gray-600">
                                —
                              </span>
                            ) : (
                              <div
                                title={t('lbal.cellTitle', {
                                  taken: fmt(c.taken),
                                  entitled: fmt(c.entitled)
                                })}
                              >
                                <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                                  {fmt(c.available)}
                                </span>
                                <span className="tabular-nums text-slate-400">
                                  {' '}
                                  / {fmt(c.entitled)}
                                </span>
                                {c.taken > 0 && (
                                  <p className="text-[11px] text-rose-500">
                                    {t('lbal.taken', { n: fmt(c.taken) })}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="light"
                          isIconOnly
                          aria-label={t('lbal.edit')}
                          onPress={() => openEdit(p)}
                        >
                          <Edit2 size={16} color="currentColor" />
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-400">{t('lbal.legend')}</p>
        </div>
      )}

      <Modal isOpen={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <ModalContent>
          <ModalHeader className="flex flex-col">
            {t('lbal.editTitle', { name: editing?.name || '' })}
            <span className="text-sm font-normal text-slate-500 dark:text-gray-400">
              {t('lbal.editHint', { year })}
            </span>
          </ModalHeader>
          <ModalBody className="gap-3">
            {data?.types.map((ty) => {
              const c = editing?.balances[ty.id];
              return (
                <div key={ty.id} className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-800 dark:text-gray-100">
                      {ty.name}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      {t('lbal.takenSoFar', { n: fmt(c?.taken ?? 0) })}
                    </p>
                  </div>
                  <Input
                    size="sm"
                    type="number"
                    className="w-28"
                    variant="bordered"
                    aria-label={ty.name}
                    placeholder="—"
                    value={values[ty.id] ?? ''}
                    onValueChange={(v) =>
                      setValues((s) => ({ ...s, [ty.id]: v }))
                    }
                    endContent={
                      <span className="text-xs text-slate-400">
                        {t('lbal.days')}
                      </span>
                    }
                  />
                </div>
              );
            })}
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={() => setEditing(null)}>
              {t('lbal.cancel')}
            </Button>
            <Button
              color="primary"
              className="bg-indigo-600"
              isLoading={saving}
              isDisabled={invalid}
              onPress={save}
            >
              {t('lbal.save')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal isOpen={startOpen} onOpenChange={setStartOpen} size="md">
        <ModalContent>
          <ModalHeader>{t('lbal.yearTitle', { year })}</ModalHeader>
          <ModalBody>
            <p className="text-sm text-slate-600 dark:text-gray-300">
              {data?.started
                ? t('lbal.periodHintStarted')
                : t('lbal.periodHint')}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Input
                type="date"
                label={t('lbal.startDate')}
                value={from}
                min={`${year}-01-01`}
                max={`${year}-12-31`}
                onValueChange={setFrom}
                variant="bordered"
              />
              <Input
                type="date"
                label={t('lbal.expiryDate')}
                value={until}
                min={from || `${year}-01-01`}
                max={`${year}-12-31`}
                onValueChange={setUntil}
                variant="bordered"
              />
            </div>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {t('lbal.expiryRule')}
            </p>
          </ModalBody>
          <ModalFooter>
            {data?.started && (
              <Button
                color="danger"
                variant="flat"
                isLoading={busy === 'delete'}
                isDisabled={!!busy}
                onPress={removeYear}
                className="mr-auto"
              >
                {t('lbal.deleteYear', { year })}
              </Button>
            )}
            <Button variant="light" onPress={() => setStartOpen(false)}>
              {t('lbal.cancel')}
            </Button>
            <Button
              color="primary"
              className="bg-indigo-600"
              isLoading={busy === 'start'}
              isDisabled={!!busy}
              onPress={generate}
            >
              {data?.started ? t('lbal.savePeriod') : t('lbal.generate')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
