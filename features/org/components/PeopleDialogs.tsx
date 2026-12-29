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
    <p className="flex items-center gap-1.5 text-xs font-normal text-muted-foreground">
      <Crown1
        size={14}
        color="currentColor"
        variant="Bold"
        className="shrink-0 text-amber-500"
        aria-hidden
      />
      {t('org.pm.reportTo', { name: unit.head.name })}
    </p>
  ) : (
    <p className="text-xs font-normal text-warning-text">
      {t('org.pm.noHead')}
    </p>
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
      toast.error(errorMessage(e, t('empxOrgset.addFailed')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={!!unit}
      onClose={onClose}
      size="2xl"
      placement="auto"
      scrollBehavior="inside"
    >
      <ModalContent>
        {unit && (
          <>
            <ModalHeader className="flex items-start gap-3">
              <UnitTypeIcon type={unit.type} size={20} boxed />
              <div className="min-w-0">
                <p className="break-words">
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
                aria-label={t('org.pm.searchPeople')}
                type="search"
                value={query}
                onValueChange={setQuery}
                isClearable
                onClear={() => setQuery('')}
                startContent={
                  <SearchNormal1
                    size={16}
                    color="currentColor"
                    className="text-muted-foreground"
                    aria-hidden
                  />
                }
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label={t('org.table.show')}
                  className="flex flex-wrap gap-1 rounded-lg bg-gray-100 p-1 dark:bg-white/5"
                >
                  {(['all', 'none', 'other'] as Filter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={filter === f}
                      onClick={() => setFilter(f)}
                      className={`min-h-10 rounded-md px-3 py-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 ${
                        filter === f
                          ? 'bg-background text-primary-text shadow-sm'
                          : 'text-secondary-fg hover:text-foreground'
                      }`}
                    >
                      {t(`org.pm.filter_${f}`)}{' '}
                      <span className="tabular-nums text-muted-foreground">
                        {counts[f]}
                      </span>
                    </button>
                  ))}
                </div>
                {selectable.length > 0 && (
                  <button
                    type="button"
                    className="min-h-10 rounded-lg px-2 text-sm font-medium text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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

              <div className="max-h-[340px] min-h-[200px] overflow-y-auto rounded-2xl border border-border">
                {shown.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">
                    {t('org.noMatch')}
                  </p>
                ) : (
                  shown.map((p) => {
                    const here = p.unitId === unit.id;
                    const on = picked.has(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-0 ${
                          here
                            ? 'cursor-default bg-gray-50 dark:bg-white/5'
                            : 'cursor-pointer hover:bg-gray-50 dark:hover:bg-white/5'
                        } ${on ? 'bg-primary-soft' : ''}`}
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
                          <p className="break-words text-sm font-medium text-foreground">
                            {p.name}
                          </p>
                          <p className="break-words text-xs text-muted-foreground">
                            {p.position || p.loginId}
                          </p>
                          {/* phones: the unit under the name, so long names wrap instead of being cut */}
                          {!here && p.unitId && (
                            <p className="break-words text-xs text-muted-foreground sm:hidden">
                              {p.unitPath || p.unitName}
                            </p>
                          )}
                        </div>
                        {here ? (
                          <span className="shrink-0 rounded-full bg-success-soft px-2 py-0.5 text-xs font-semibold text-success-text">
                            {t('org.pm.alreadyHere')}
                          </span>
                        ) : p.unitId ? (
                          <span
                            className="hidden max-w-[40%] break-words rounded-2xl bg-neutral-soft px-2 py-0.5 text-right text-xs text-neutral-text sm:inline"
                            title={p.unitPath || p.unitName || ''}
                          >
                            {p.unitName}
                          </span>
                        ) : (
                          <span className="shrink-0 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning-text">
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
              <p
                className="mr-auto text-sm text-muted-foreground"
                aria-live="polite"
              >
                {picked.size > 0
                  ? t('org.pm.selected', { n: picked.size })
                  : t('org.pm.pickHint')}
              </p>
              <Button variant="light" onPress={onClose}>
                {t('common.cancel')}
              </Button>
              <Button
                color="primary"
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
      toast.error(errorMessage(e, t('empxOrgset.moveFailed')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={!!personIds && moving.length > 0}
      onClose={onClose}
      size="xl"
      placement="auto"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex items-center gap-3">
          <div className="flex -space-x-2">
            {moving.slice(0, 3).map((p) => (
              <span key={p.id} className="rounded-full ring-2 ring-background">
                <PersonAvatar name={p.name} photo={p.photo} size={32} />
              </span>
            ))}
          </div>
          <div className="min-w-0">
            <p className="break-words">
              {single
                ? t('org.pm.moveOne', { name: single.name })
                : t('org.pm.moveMany', { n: moving.length })}
            </p>
            <p className="break-words text-xs font-normal text-muted-foreground">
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
            aria-label={t('org.pm.searchUnits')}
            type="search"
            value={query}
            onValueChange={setQuery}
            isClearable
            onClear={() => setQuery('')}
            startContent={
              <SearchNormal1
                size={16}
                color="currentColor"
                className="text-muted-foreground"
                aria-hidden
              />
            }
          />
          <div className="max-h-[320px] min-h-[200px] overflow-y-auto rounded-2xl border border-border p-1">
            {shown.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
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
                    aria-pressed={on}
                    onClick={() => setTarget(unit.id)}
                    className={`flex min-h-10 w-full items-center gap-2 rounded-lg py-2 pr-3 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${
                      on
                        ? 'bg-primary text-primary-foreground'
                        : isCurrent
                        ? 'cursor-default bg-gray-50 text-muted-foreground dark:bg-white/5'
                        : 'text-foreground hover:bg-gray-50 dark:hover:bg-white/5'
                    }`}
                    style={{ paddingLeft: 8 + (q ? 0 : depth * 18) }}
                  >
                    <UnitTypeIcon type={unit.type} size={13} boxed />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-medium">
                        {unit.name}
                      </span>
                      {q && unit.path && unit.path !== unit.name && (
                        <span
                          className={`block break-words text-xs ${
                            on
                              ? 'text-primary-foreground'
                              : 'text-muted-foreground'
                          }`}
                        >
                          {unit.path}
                        </span>
                      )}
                    </span>
                    {isCurrent && (
                      <span className="shrink-0 text-xs font-semibold uppercase">
                        {t('org.pm.current')}
                      </span>
                    )}
                    {on && (
                      <TickCircle
                        size={18}
                        color="currentColor"
                        variant="Bold"
                        aria-hidden
                      />
                    )}
                    {!on && !isCurrent && (
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                        {unit.memberCount}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {chosen && (
            <div className="flex items-center gap-3 rounded-2xl bg-primary-soft px-4 py-3">
              <ArrowRight
                size={18}
                color="currentColor"
                className="shrink-0 text-primary-text"
                aria-hidden
              />
              <div className="min-w-0">
                <p className="break-words text-sm font-semibold text-primary-text">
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
