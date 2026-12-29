'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { ErrorState } from '@/components/ui/error-state';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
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
  const { t, lang } = useI18n();
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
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
      ? new Date(d + 'T00:00:00').toLocaleDateString(
          lang === 'km' ? 'km-KH' : 'en-US',
          {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
          }
        )
      : '';
  const expired =
    !!data?.validUntil &&
    data.validUntil < new Date().toISOString().slice(0, 10);

  const load = useCallback(() => {
    setData(null);
    setLoadError(null);
    ihttps
      .get(`/v1/leave-ops/balances?year=${year}`)
      .then((r) => setData(r.data.payload))
      .catch((e) =>
        setLoadError(t('lbal.loadFailed', { msg: errorMessage(e) }))
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const columns: Column<Person>[] = [
    {
      key: 'person',
      header: t('lbal.employee'),
      phone: 'title',
      cell: (p) => (
        <span className="flex items-center gap-3">
          <PersonAvatar name={p.name} photo={p.photo} size={32} />
          <span className="min-w-0">
            <span className="block break-words font-medium text-foreground">
              {p.name}
            </span>
            <span className="block break-words text-xs font-normal text-muted-foreground">
              {p.position || p.loginId}
            </span>
          </span>
        </span>
      )
    },
    {
      key: 'unit',
      header: t('lbal.unit'),
      className: 'text-secondary-fg',
      cell: (p) => p.unitName || '—'
    },
    ...(data?.types || []).map<Column<Person>>((ty) => ({
      key: `type-${ty.id}`,
      header: ty.name,
      className: 'text-right',
      cell: (p) => {
        const c = p.balances[ty.id];
        if (c?.entitled == null)
          return (
            <span className="text-muted-foreground" aria-hidden>
              —
            </span>
          );
        return (
          <span
            className="inline-block text-right"
            title={t('lbal.cellTitle', {
              taken: fmt(c.taken),
              entitled: fmt(c.entitled)
            })}
          >
            <span className="sr-only">
              {t('lbal.leftOf', {
                left: fmt(c.available),
                entitled: fmt(c.entitled)
              })}
            </span>
            <span aria-hidden>
              <span className="font-semibold tabular-nums text-foreground">
                {fmt(c.available)}
              </span>
              <span className="tabular-nums text-muted-foreground">
                {' '}
                / {fmt(c.entitled)}
              </span>
            </span>
            {c.taken > 0 && (
              <span className="block text-xs text-danger-text">
                {t('lbal.taken', { n: fmt(c.taken) })}
              </span>
            )}
          </span>
        );
      }
    }))
  ];

  return (
    <>
      {loadError ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : !data ? (
        <ListSkeleton rows={6} columns={6} />
      ) : (
        <div className="space-y-3">
          {!data.started && (
            <Banner
              tone="warning"
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setStartOpen(true)}
                >
                  {t('lbal.startYear', { year })}
                </Button>
              }
            >
              {t('lbal.notStarted', { year })}
            </Banner>
          )}
          {data.started && (
            <div className="flex flex-wrap items-center gap-2 text-sm text-secondary-fg">
              <span>
                {t('lbal.period', {
                  from: fmtDate(data.validFrom),
                  until: fmtDate(data.validUntil)
                })}
              </span>
              {expired && <Badge tone="danger">{t('lbal.expired')}</Badge>}
            </div>
          )}
          {data.started && !!data.missing?.length && (
            <Banner
              tone="warning"
              action={
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busy === 'start'}
                  onClick={start}
                >
                  {data.missing.length === 1
                    ? t('obal.addOne')
                    : t('obal.addThem')}
                </Button>
              }
            >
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
            </Banner>
          )}
          <ResponsiveList
            rows={shown}
            columns={columns}
            rowKey={(p) => p.id}
            empty={t('lbal.empty')}
            pageSize={50}
            actions={[
              {
                label: t('lbal.edit'),
                ariaLabel: (p) => t('lbal.editAria', { name: p.name }),
                onPress: openEdit
              }
            ]}
          />
          <p className="text-xs text-muted-foreground">{t('lbal.legend')}</p>
        </div>
      )}

      <Modal
        isOpen={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <span className="text-lg font-semibold">
              {t('lbal.editTitle', { name: editing?.name || '' })}
            </span>
            <span className="text-sm font-normal text-muted-foreground">
              {t('lbal.editHint', { year })}
            </span>
          </ModalHeader>
          <ModalBody className="gap-4">
            {data?.types.map((ty) => {
              const c = editing?.balances[ty.id];
              return (
                <div key={ty.id} className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">
                      {ty.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {t('lbal.takenSoFar', { n: fmt(c?.taken ?? 0) })}
                    </p>
                  </div>
                  <Input
                    type="number"
                    className="w-32 shrink-0"
                    variant="bordered"
                    aria-label={ty.name}
                    placeholder="—"
                    value={values[ty.id] ?? ''}
                    onValueChange={(v) =>
                      setValues((s) => ({ ...s, [ty.id]: v }))
                    }
                    endContent={
                      <span className="text-xs text-muted-foreground">
                        {t('lbal.days')}
                      </span>
                    }
                  />
                </div>
              );
            })}
          </ModalBody>
          <ModalFooter>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              {t('lbal.cancel')}
            </Button>
            <Button loading={saving} disabled={invalid} onClick={save}>
              {t('lbal.save')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={startOpen}
        onOpenChange={setStartOpen}
        size="md"
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader className="text-lg font-semibold">
            {t('lbal.yearTitle', { year })}
          </ModalHeader>
          <ModalBody className="gap-4">
            <p className="text-sm text-secondary-fg">
              {data?.started
                ? t('lbal.periodHintStarted')
                : t('lbal.periodHint')}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                type="date"
                label={t('lbal.startDate')}
                labelPlacement="outside"
                value={from}
                min={`${year}-01-01`}
                max={`${year}-12-31`}
                onValueChange={setFrom}
                variant="bordered"
              />
              <Input
                type="date"
                label={t('lbal.expiryDate')}
                labelPlacement="outside"
                value={until}
                min={from || `${year}-01-01`}
                max={`${year}-12-31`}
                onValueChange={setUntil}
                variant="bordered"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              {t('lbal.expiryRule')}
            </p>
          </ModalBody>
          <ModalFooter className="flex-wrap">
            {data?.started && (
              <Button
                variant="danger-outline"
                loading={busy === 'delete'}
                disabled={!!busy}
                onClick={removeYear}
                className="sm:mr-auto"
              >
                {t('lbal.deleteYear', { year })}
              </Button>
            )}
            <Button variant="secondary" onClick={() => setStartOpen(false)}>
              {t('lbal.cancel')}
            </Button>
            <Button
              loading={busy === 'start'}
              disabled={!!busy}
              onClick={generate}
            >
              {data?.started ? t('lbal.savePeriod') : t('lbal.generate')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </>
  );
}
