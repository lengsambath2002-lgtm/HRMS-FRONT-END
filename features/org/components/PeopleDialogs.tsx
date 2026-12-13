'use client';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Checkbox,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { ArrowRight, Crown1, SearchNormal1, TickCircle } from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import { addUnitMembers, OrgUnit, Person } from '@/features/org/api/org';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { PersonAvatar, UnitTypeIcon } from '@/features/org/components/common';

const today = () => new Date().toISOString().slice(0, 10);
const byOrder = (a: OrgUnit, b: OrgUnit) =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

/** Effective date and optional reason, shared by both dialogs (kept in the person's history). */
function WhenAndWhy({
  date,
  reason,
  onDate,
  onReason
}: {
  date: string;
  reason: string;
  onDate: (v: string) => void;
  onReason: (v: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[180px_1fr]">
      <Input
        type="date"
        size="sm"
        label={t('org.pm.effective')}
        value={date}
        onValueChange={onDate}
      />
      <Input
        size="sm"
        label={t('org.pm.reason')}
        placeholder={t('org.optional')}
        value={reason}
        onValueChange={onReason}
      />
    </div>
  );
}

/** Who the moved people will report to after the move. */
function ReportsTo({ unit }: { unit: OrgUnit }) {
  const { t } = useI18n();
  return unit.head ? (
    <p className="flex items-center gap-1.5 text-xs text-gray-500">
      <Crown1 size={13} color="#F59E0B" variant="Bold" />
      {t('org.pm.reportTo', { name: unit.head.name })}
    </p>
  ) : (
    <p className="text-xs text-amber-600">{t('org.pm.noHead')}</p>
  );
}

// ======================================================================= add people to a unit

type Filter = 'all' | 'none' | 'other';

export function AddPeopleDialog({
  unit,
  people,
  onClose,
  onDone
}: {
  unit: OrgUnit | null;
  people: Person[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!unit) return;
    setQuery('');
    setFilter('all');
    setPicked(new Set());
    setDate(today());
    setReason('');
  }, [unit]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return people
      .filter((p) =>
        filter === 'none'
          ? !p.unitId
          : filter === 'other'
          ? !!p.unitId && p.unitId !== unit?.id
          : true
      )
      .filter(
        (p) =>
          !q ||
          [p.name, p.position, p.loginId, p.unitName].some((v) =>
            (v || '').toLowerCase().includes(q)
          )
      )
      .sort(
        (a, b) =>
          Number(a.unitId === unit?.id) - Number(b.unitId === unit?.id) ||
          a.name.localeCompare(b.name)
      );
  }, [people, query, filter, unit]);

  const selectable = shown.filter((p) => p.unitId !== unit?.id);
  const allPicked =
    selectable.length > 0 && selectable.every((p) => picked.has(p.id));
  const counts = {
    all: people.length,
    none: people.filter((p) => !p.unitId).length,
    other: people.filter((p) => p.unitId && p.unitId !== unit?.id).length
  };

  const toggle = (id: number) =>
    setPicked((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const save = async () => {
    if (!unit || !picked.size) return;
    setSaving(true);
    try {
      await addUnitMembers(
        unit.id,
        Array.from(picked),
        date,
        reason.trim() || undefined
      );
      toast.success(t('org.pm.added', { n: picked.size, unit: unit.name }));
      onDone();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not add.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={!!unit} onClose={onClose} size="2xl" scrollBehavior="inside">
      <ModalContent>
        {unit && (
          <>
            <ModalHeader className="flex items-start gap-3">
              <UnitTypeIcon type={unit.type} size={20} boxed />
              <div className="min-w-0">
                <p className="truncate">
                  {t('org.pm.addTitle', { unit: unit.name })}
                </p>
                <ReportsTo unit={unit} />
              </div>
            </ModalHeader>
            <ModalBody className="gap-3">
              <Input
                autoFocus
                size="sm"
                placeholder={t('org.pm.searchPeople')}
                value={query}
                onValueChange={setQuery}
                isClearable
                onClear={() => setQuery('')}
                startContent={<SearchNormal1 size={14} color="#9CA3AF" />}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex gap-1 rounded-lg bg-gray-100 p-1 dark:bg-gray-800">
                  {(['all', 'none', 'other'] as Filter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFilter(f)}
                      className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                        filter === f
                          ? 'bg-white text-indigo-700 shadow-sm dark:bg-gray-900'
                          : 'text-gray-500 hover:text-gray-800'
                      }`}
                    >
                      {t(`org.pm.filter_${f}`)}{' '}
                      <span className="text-gray-400">{counts[f]}</span>
                    </button>
                  ))}
                </div>
                {selectable.length > 0 && (
                  <button
                    type="button"
                    className="text-xs font-medium text-indigo-600 hover:underline"
                    onClick={() =>
                      setPicked((s) => {
                        const n = new Set(s);
                        selectable.forEach((p) =>
                          allPicked ? n.delete(p.id) : n.add(p.id)
                        );
                        return n;
                      })
                    }
                  >
                    {allPicked
                      ? t('org.pm.unselectShown')
                      : t('org.pm.selectShown', { n: selectable.length })}
                  </button>
                )}
              </div>

              <div className="max-h-[340px] min-h-[200px] overflow-y-auto rounded-xl border border-gray-100 dark:border-gray-800">
                {shown.length === 0 ? (
                  <p className="py-10 text-center text-sm text-gray-400">
                    {t('org.noMatch')}
                  </p>
                ) : (
                  shown.map((p) => {
                    const here = p.unitId === unit.id;
                    const on = picked.has(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`flex items-center gap-3 border-b border-gray-50 px-3 py-2.5 last:border-0 dark:border-gray-800 ${
                          here
                            ? 'cursor-default opacity-60'
                            : 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/60'
                        } ${on ? 'bg-indigo-50/60 dark:bg-indigo-500/10' : ''}`}
                      >
                        <Checkbox
                          size="sm"
                          isSelected={on || here}
                          isDisabled={here}
                          onValueChange={() => toggle(p.id)}
                          aria-label={p.name}
                        />
                        <PersonAvatar name={p.name} photo={p.photo} size={32} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-gray-800 dark:text-gray-100">
                            {p.name}
                          </p>
                          <p className="truncate text-[11px] text-gray-500">
                            {p.position || p.loginId}
                          </p>
                        </div>
                        {here ? (
                          <span className="rounded-full bg-green-50 px-2 py-0.5 text-[11px] font-semibold text-green-700">
                            {t('org.pm.alreadyHere')}
                          </span>
                        ) : p.unitId ? (
                          <span
                            className="max-w-[160px] truncate rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600 dark:bg-gray-800"
                            title={p.unitPath || p.unitName || ''}
                          >
                            {p.unitName}
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                            {t('org.notInUnit')}
                          </span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>
              <WhenAndWhy
                date={date}
                reason={reason}
                onDate={setDate}
                onReason={setReason}
              />
            </ModalBody>
            <ModalFooter className="items-center">
              <p className="mr-auto text-xs text-gray-500">
                {picked.size > 0
                  ? t('org.pm.selected', { n: picked.size })
                  : t('org.pm.pickHint')}
              </p>
              <Button variant="light" onPress={onClose}>
                {t('common.cancel')}
              </Button>
              <Button
                color="primary"
                className="bg-indigo-600"
                isDisabled={!picked.size}
                isLoading={saving}
                onPress={save}
              >
                {picked.size
                  ? t('org.pm.addN', { n: picked.size })
                  : t('org.pm.addPeople')}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}

// ======================================================================= move people to another unit

export function MoveToUnitDialog({
  personIds,
  people,
  units,
  onClose,
  onDone
}: {
  personIds: number[] | null;
  people: Person[];
  units: OrgUnit[];
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState<number | null>(null);
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!personIds) return;
    setQuery('');
    setTarget(null);
    setDate(today());
    setReason('');
  }, [personIds]);

  const moving = useMemo(
    () => people.filter((p) => personIds?.includes(p.id)),
    [people, personIds]
  );
  const currentUnits = new Set(moving.map((p) => p.unitId));
  const single = moving.length === 1 ? moving[0] : null;

  // The tree flattened in display order, with each unit's depth.
  const rows = useMemo(() => {
    const ids = new Set(units.map((u) => u.id));
    const kids = new Map<number | null, OrgUnit[]>();
    units.forEach((u) => {
      const p = u.parentId && ids.has(u.parentId) ? u.parentId : null;
      kids.set(p, [...(kids.get(p) || []), u]);
    });
    const out: { unit: OrgUnit; depth: number }[] = [];
    const walk = (pid: number | null, depth: number) =>
      (kids.get(pid) || []).sort(byOrder).forEach((u) => {
        out.push({ unit: u, depth });
        walk(u.id, depth + 1);
      });
    walk(null, 0);
    return out;
  }, [units]);

  const q = query.trim().toLowerCase();
  const shown = q
    ? rows.filter(({ unit }) =>
        [unit.name, unit.code, unit.path, unit.head?.name].some((v) =>
          (v || '').toLowerCase().includes(q)
        )
      )
    : rows;
  const chosen = target ? units.find((u) => u.id === target) || null : null;

  const save = async () => {
    if (!chosen || !moving.length) return;
    const ids = moving.filter((p) => p.unitId !== chosen.id).map((p) => p.id);
    if (!ids.length) return onClose();
    setSaving(true);
    try {
      await addUnitMembers(chosen.id, ids, date, reason.trim() || undefined);
      toast.success(
        single
          ? t('org.pm.movedOne', { name: single.name, unit: chosen.name })
          : t('org.pm.movedMany', { n: ids.length, unit: chosen.name })
      );
      onDone();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not move.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={!!personIds && moving.length > 0}
      onClose={onClose}
      size="xl"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex items-center gap-3">
          <div className="flex -space-x-2">
            {moving.slice(0, 3).map((p) => (
              <span
                key={p.id}
                className="rounded-full ring-2 ring-white dark:ring-gray-900"
              >
                <PersonAvatar name={p.name} photo={p.photo} size={32} />
              </span>
            ))}
          </div>
          <div className="min-w-0">
            <p className="truncate">
              {single
                ? t('org.pm.moveOne', { name: single.name })
                : t('org.pm.moveMany', { n: moving.length })}
            </p>
            <p className="truncate text-xs font-normal text-gray-500">
              {single
                ? t('org.pm.now', {
                    unit: single.unitName || t('org.notInUnit')
                  })
                : t('org.pm.fromUnits', {
                    n: new Set(moving.map((p) => p.unitName || '-')).size
                  })}
            </p>
          </div>
        </ModalHeader>
        <ModalBody className="gap-3">
          <Input
            autoFocus
            size="sm"
            placeholder={t('org.pm.searchUnits')}
            value={query}
            onValueChange={setQuery}
            isClearable
            onClear={() => setQuery('')}
            startContent={<SearchNormal1 size={14} color="#9CA3AF" />}
          />
          <div className="max-h-[320px] min-h-[200px] overflow-y-auto rounded-xl border border-gray-100 p-1 dark:border-gray-800">
            {shown.length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-400">
                {t('org.noMatch')}
              </p>
            ) : (
              shown.map(({ unit, depth }) => {
                const isCurrent = single
                  ? single.unitId === unit.id
                  : currentUnits.size === 1 && currentUnits.has(unit.id);
                const on = target === unit.id;
                return (
                  <button
                    key={unit.id}
                    type="button"
                    disabled={isCurrent}
                    onClick={() => setTarget(unit.id)}
                    className={`flex w-full items-center gap-2 rounded-lg py-2 pr-3 text-left text-sm transition ${
                      on
                        ? 'bg-indigo-600 text-white'
                        : isCurrent
                        ? 'cursor-default opacity-50'
                        : 'hover:bg-gray-50 dark:hover:bg-gray-800/60'
                    }`}
                    style={{ paddingLeft: 8 + (q ? 0 : depth * 18) }}
                  >
                    <UnitTypeIcon type={unit.type} size={13} boxed />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">
                        {unit.name}
                      </span>
                      {q && unit.path && unit.path !== unit.name && (
                        <span
                          className={`block truncate text-[11px] ${
                            on ? 'text-indigo-100' : 'text-gray-400'
                          }`}
                        >
                          {unit.path}
                        </span>
                      )}
                    </span>
                    {isCurrent && (
                      <span className="text-[11px] font-semibold uppercase">
                        {t('org.pm.current')}
                      </span>
                    )}
                    {on && <TickCircle size={18} color="#fff" variant="Bold" />}
                    {!on && !isCurrent && (
                      <span className="text-[11px] text-gray-400">
                        {unit.memberCount}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {chosen && (
            <div className="flex items-center gap-3 rounded-xl bg-indigo-50 px-4 py-3 dark:bg-indigo-500/10">
              <ArrowRight size={18} color="#4F46E5" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-indigo-900 dark:text-indigo-200">
                  {chosen.path || chosen.name}
                </p>
                <ReportsTo unit={chosen} />
              </div>
            </div>
          )}
          <WhenAndWhy
            date={date}
            reason={reason}
            onDate={setDate}
            onReason={setReason}
          />
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            color="primary"
            className="bg-indigo-600"
            isDisabled={!chosen}
            isLoading={saving}
            onPress={save}
          >
            {chosen
              ? t('org.pm.moveHere', { unit: chosen.name })
              : t('org.pm.chooseUnit')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
