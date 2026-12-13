'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragMoveEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors
} from '@dnd-kit/core';
import {
  Button,
  Checkbox,
  Chip,
  Input,
  Switch,
  Tooltip
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import {
  Add,
  ArrowDown2,
  ArrowSwapHorizontal,
  ArrowRight2,
  Briefcase,
  Buildings2,
  Crown1,
  Edit2,
  Element3,
  People,
  SearchNormal1,
  Trash,
  UserAdd,
  UserOctagon
} from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  addUnitMembers,
  data,
  deleteUnit,
  mayBeUnder,
  moveUnit,
  OrgTree,
  orgPeople,
  orgTree,
  OrgUnit,
  Person,
  setUnitHead,
  UNIT_ACCENT,
  unitMembers
} from '@/features/org/api/org';
import {
  EmptyState,
  PersonAvatar,
  PersonPicker,
  UnitTypeBadge,
  UnitTypeIcon
} from '@/features/org/components/common';
import UnitDialog from '@/features/org/components/UnitDialog';
import AssignmentDialog from '@/features/org/components/AssignmentDialog';
import {
  AddPeopleDialog,
  MoveToUnitDialog
} from '@/features/org/components/PeopleDialogs';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { PanelSkeleton } from '@/components/ui/skeletons';

type DropPos = 'before' | 'inside' | 'after';
type Indicator = { overId: string; pos: DropPos } | null;

const byOrder = (a: OrgUnit, b: OrgUnit) =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);

/** Units the given unit contains (itself included). */
function subtreeIds(units: OrgUnit[], id: number) {
  const ids = new Set<number>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    units.forEach((u) => {
      if (u.parentId && ids.has(u.parentId) && !ids.has(u.id)) {
        ids.add(u.id);
        grew = true;
      }
    });
  }
  return ids;
}

export default function OrgStructure({
  canEdit,
  canMovePeople
}: {
  canEdit: boolean;
  canMovePeople: boolean;
}) {
  const { t } = useI18n();
  const [tree, setTree] = useState<OrgTree | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [expanded, setExpanded] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState('');
  const [members, setMembers] = useState<Person[] | null>(null);
  const [includeSub, setIncludeSub] = useState(false);
  const [peopleQuery, setPeopleQuery] = useState('');
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [dragging, setDragging] = useState<string | null>(null);
  const [indicator, setIndicator] = useState<Indicator>(null);
  const [dialog, setDialog] = useState<{
    unit: OrgUnit | null;
    parentId?: number | null;
  } | null>(null);
  const [assignFor, setAssignFor] = useState<number | null>(null);
  const [addTo, setAddTo] = useState<OrgUnit | null>(null);
  const [moveIds, setMoveIds] = useState<number[] | null>(null);

  const units = useMemo(() => tree?.units || [], [tree]);
  const byId = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const childrenOf = useMemo(() => {
    const m = new Map<number | null, OrgUnit[]>();
    units.forEach((u) => {
      const p = u.parentId && byId.has(u.parentId) ? u.parentId : null;
      m.set(p, [...(m.get(p) || []), u]);
    });
    m.forEach((list) => list.sort(byOrder));
    return m;
  }, [units, byId]);
  const selected = selectedId ? byId.get(selectedId) || null : null;

  const loadTree = useCallback(async () => {
    try {
      const [tr, p] = await Promise.all([orgTree(), orgPeople()]);
      const next = data<OrgTree>(tr);
      setTree(next);
      setPeople(data<Person[]>(p) || []);
      setExpanded((prev) => {
        if (prev.size) return prev;
        // open the first two levels the first time
        const open = new Set<number>();
        next.units.forEach((u) => {
          if (!u.parentId) open.add(u.id);
        });
        return open;
      });
    } catch (e) {
      toast.error(errorMessage(e, 'Could not load the organization.'));
    }
  }, []);

  const loadMembers = useCallback(async () => {
    if (!selectedId) {
      setMembers(null);
      return;
    }
    try {
      setMembers(
        data<Person[]>(await unitMembers(selectedId, includeSub)) || []
      );
    } catch {
      setMembers([]);
    }
  }, [selectedId, includeSub]);

  useEffect(() => {
    loadTree();
  }, [loadTree]);
  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const refresh = async () => {
    await loadTree();
    await loadMembers();
  };

  // ------------------------------------------------------------ search
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    const show = new Set<number>();
    units.forEach((u) => {
      if (
        u.name.toLowerCase().includes(q) ||
        u.code?.toLowerCase().includes(q) ||
        u.head?.name?.toLowerCase().includes(q)
      ) {
        let cur: OrgUnit | undefined = u;
        while (cur) {
          show.add(cur.id);
          cur = cur.parentId ? byId.get(cur.parentId) : undefined;
        }
      }
    });
    return show;
  }, [search, units, byId]);

  // ------------------------------------------------------------ drag and drop
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const draggedPeople = (id: string): number[] => {
    const pid = Number(id.split(':')[1]);
    return picked.has(pid) ? Array.from(picked) : [pid];
  };

  const onDragStart = (e: DragStartEvent) => setDragging(String(e.active.id));

  const onDragMove = (e: DragMoveEvent) => {
    const over = e.over;
    if (!over) return setIndicator(null);
    const overId = String(over.id);
    const activeId = String(e.active.id);
    if (overId === 'root' || activeId.startsWith('person:'))
      return setIndicator({ overId, pos: 'inside' });
    const r = e.active.rect.current.translated;
    if (!r) return setIndicator({ overId, pos: 'inside' });
    const rel = (r.top + r.height / 2 - over.rect.top) / over.rect.height;
    setIndicator({
      overId,
      pos: rel < 0.3 ? 'before' : rel > 0.7 ? 'after' : 'inside'
    });
  };

  const onDragEnd = async (e: DragEndEvent) => {
    const activeId = String(e.active.id);
    const ind = indicator;
    setDragging(null);
    setIndicator(null);
    if (!e.over || !ind) return;
    const overId = String(e.over.id);

    if (activeId.startsWith('person:')) {
      if (!overId.startsWith('unit:')) return;
      const target = byId.get(Number(overId.split(':')[1]));
      if (!target) return;
      const ids = draggedPeople(activeId).filter(
        (pid) => people.find((p) => p.id === pid)?.unitId !== target.id
      );
      if (!ids.length) return;
      try {
        await addUnitMembers(target.id, ids);
        const names = ids
          .map((pid) => people.find((p) => p.id === pid)?.name)
          .filter(Boolean);
        toast.success(
          `${
            names.length === 1 ? names[0] : `${names.length} people`
          } moved to ${target.name}` +
            (target.head ? ` · now reporting to ${target.head.name}` : '')
        );
        setPicked(new Set());
        await refresh();
      } catch (err) {
        toast.error(errorMessage(err, 'Could not move.'));
      }
      return;
    }

    // a unit
    const unit = byId.get(Number(activeId.split(':')[1]));
    if (!unit) return;
    let parentId: number | null;
    let index: number | undefined;
    if (overId === 'root') {
      parentId = null;
    } else {
      const target = byId.get(Number(overId.split(':')[1]));
      if (!target || target.id === unit.id) return;
      if (ind.pos === 'inside') {
        parentId = target.id;
      } else {
        parentId =
          target.parentId && byId.has(target.parentId) ? target.parentId : null;
        const siblings = (childrenOf.get(parentId) || []).filter(
          (s) => s.id !== unit.id
        );
        index =
          siblings.findIndex((s) => s.id === target.id) +
          (ind.pos === 'after' ? 1 : 0);
      }
    }
    if (parentId !== null) {
      if (subtreeIds(units, unit.id).has(parentId))
        return toast.error('A unit cannot go inside its own sub-unit.');
      const parent = byId.get(parentId)!;
      if (!mayBeUnder(unit.type, parent.type)) {
        return toast.error(
          t('org.typeNotUnder', {
            type: t(`org.type.${unit.type}`),
            parent: t(`org.type.${parent.type}`)
          })
        );
      }
    }
    if (parentId === (unit.parentId ?? null) && index === undefined) return;
    try {
      const res = await moveUnit(unit.id, parentId, index);
      setTree(data<OrgTree>(res));
      if (parentId) setExpanded((s) => new Set(s).add(parentId!));
      toast.success(`${unit.name} moved`);
      loadMembers();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not move the unit.'));
    }
  };

  // ------------------------------------------------------------ actions
  const remove = async (u: OrgUnit) => {
    if (!(await confirmAction(t('org.deleteConfirm', { name: u.name }))))
      return;
    try {
      await deleteUnit(u.id);
      toast.success('Unit deleted');
      setSelectedId(u.parentId);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const changeHead = async (userId: number | null) => {
    if (!selected) return;
    try {
      await setUnitHead(selected.id, userId);
      toast.success(
        userId
          ? 'Head updated · people below now report to them'
          : 'Head removed'
      );
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const movePicked = async () => {
    if (!selected || !picked.size) return;
    try {
      await addUnitMembers(selected.id, Array.from(picked));
      toast.success(`${picked.size} moved to ${selected.name}`);
      setPicked(new Set());
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const shownPeople = useMemo(() => {
    const q = peopleQuery.trim().toLowerCase();
    return people.filter(
      (p) =>
        (!onlyUnassigned || !p.unitId) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          (p.position || '').toLowerCase().includes(q) ||
          p.loginId.toLowerCase().includes(q))
    );
  }, [people, peopleQuery, onlyUnassigned]);

  if (!tree) {
    // the unit tree on the left, the chosen unit on the right
    return (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
        <PanelSkeleton rows={6} className="min-h-[420px]" />
        <PanelSkeleton rows={5} />
      </div>
    );
  }

  const draggedUnit = dragging?.startsWith('unit:')
    ? byId.get(Number(dragging.split(':')[1]))
    : null;
  const draggedCount = dragging?.startsWith('person:')
    ? draggedPeople(dragging).length
    : 0;
  const draggedPerson = dragging?.startsWith('person:')
    ? people.find((p) => p.id === Number(dragging.split(':')[1]))
    : null;

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setDragging(null);
        setIndicator(null);
      }}
    >
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[320px_minmax(0,1fr)] min-[1800px]:grid-cols-[360px_minmax(0,1fr)_300px]">
        {/* ------------------------------------------------ tree */}
        <section className="flex min-h-[420px] flex-col rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900 xl:h-[calc(100vh-230px)]">
          <div className="flex items-center justify-between gap-2 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="flex min-w-0 items-center gap-2 text-left"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#596AF4]">
                <Buildings2 size="16" color="#fff" variant="Bold" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-gray-800 dark:text-white">
                  {tree.company.name}
                </span>
                <span className="block text-[11px] text-gray-500">
                  {t('org.unitsPeople', {
                    u: units.length,
                    p: tree.employeeCount
                  })}
                </span>
              </span>
            </button>
            {canEdit && (
              <Button
                size="sm"
                color="primary"
                isIconOnly
                aria-label="Add unit"
                onPress={() => setDialog({ unit: null, parentId: selectedId })}
              >
                <Add size="18" color="currentColor" />
              </Button>
            )}
          </div>
          <div className="px-3 pt-3">
            <Input
              size="sm"
              placeholder={t('org.findUnit')}
              value={search}
              onValueChange={setSearch}
              isClearable
              onClear={() => setSearch('')}
              startContent={<SearchNormal1 size="14" color="#9CA3AF" />}
            />
            {canEdit && (
              <p className="mt-2 px-1 text-[11px] text-gray-400">
                {t('org.dragHint')}
              </p>
            )}
          </div>
          <div className="flex-1 overflow-y-auto px-2 py-2">
            {units.length === 0 ? (
              <EmptyState
                icon={<Element3 size="28" color="#9CA3AF" />}
                title={t('org.noUnits')}
                hint={t('org.noUnitsHint')}
              />
            ) : (
              (childrenOf.get(null) || []).map((u) => (
                <TreeNode
                  key={u.id}
                  unit={u}
                  depth={0}
                  childrenOf={childrenOf}
                  expanded={expanded}
                  toggle={(id) =>
                    setExpanded((s) => {
                      const n = new Set(s);
                      n.has(id) ? n.delete(id) : n.add(id);
                      return n;
                    })
                  }
                  visible={visible}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  canDrag={canEdit}
                  indicator={indicator}
                  dragging={dragging}
                />
              ))
            )}
            {canEdit && dragging?.startsWith('unit:') && (
              <RootDrop active={indicator?.overId === 'root'} />
            )}
          </div>
        </section>

        {/* ------------------------------------------------ details */}
        <section className="min-h-[420px] rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900 xl:h-[calc(100vh-230px)] xl:overflow-y-auto">
          {!selected ? (
            <CompanyPanel
              tree={tree}
              childrenOf={childrenOf}
              onSelect={setSelectedId}
              canEdit={canEdit}
              onAdd={() => setDialog({ unit: null, parentId: null })}
            />
          ) : (
            <div className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <UnitTypeBadge
                      type={selected.type}
                      label={selected.typeLabel}
                    />
                    {!selected.active && (
                      <Chip size="sm" variant="flat">
                        {t('org.inactive')}
                      </Chip>
                    )}
                    <span className="text-[11px] text-gray-400">
                      {selected.code}
                    </span>
                  </div>
                  <h2 className="mt-1 truncate text-xl font-bold text-gray-800 dark:text-white">
                    {selected.name}
                  </h2>
                  <Breadcrumb
                    unit={selected}
                    byId={byId}
                    onSelect={setSelectedId}
                  />
                  {selected.description && (
                    <p className="mt-1 text-sm text-gray-500">
                      {selected.description}
                    </p>
                  )}
                </div>
                {canEdit && (
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="flat"
                      color="primary"
                      startContent={<Add size="16" color="currentColor" />}
                      onPress={() =>
                        setDialog({ unit: null, parentId: selected.id })
                      }
                    >
                      {t('org.subUnit')}
                    </Button>
                    <Button
                      size="sm"
                      variant="flat"
                      isIconOnly
                      aria-label="Edit"
                      onPress={() => setDialog({ unit: selected })}
                    >
                      <Edit2 size="16" color="#596AF4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="flat"
                      isIconOnly
                      aria-label="Delete"
                      onPress={() => remove(selected)}
                    >
                      <Trash size="16" color="#DC2626" />
                    </Button>
                  </div>
                )}
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
                <MiniStat
                  label={t('org.inUnit')}
                  value={selected.memberCount}
                />
                <MiniStat
                  label={t('org.inclSubUnits')}
                  value={selected.totalCount}
                />
                <MiniStat
                  label={t('org.subUnits')}
                  value={selected.childCount}
                />
                <MiniStat
                  label={t('org.openPositions')}
                  value={selected.vacancyCount}
                  hint={t(
                    selected.positionCount === 1
                      ? 'org.positionOne'
                      : 'org.positionMany',
                    { n: selected.positionCount }
                  )}
                  warn={selected.vacancyCount > 0}
                />
              </div>

              {/* head */}
              <div className="mt-4 rounded-xl border border-gray-100 p-4 dark:border-gray-800">
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <Crown1 size="14" color="#F59E0B" variant="Bold" />{' '}
                  {t('org.headOf', {
                    type: t(`org.type.${selected.type}`).toLowerCase()
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {selected.head ? (
                    <div className="flex min-w-[200px] flex-1 items-center gap-3">
                      <PersonAvatar
                        name={selected.head.name}
                        photo={selected.head.photo}
                        size={40}
                      />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-gray-800 dark:text-white">
                          {selected.head.name}
                        </p>
                        <p className="truncate text-xs text-gray-500">
                          {selected.head.position || t('org.head')}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="flex-1 text-sm text-amber-600">
                      {t('org.noHeadHere')}
                    </p>
                  )}
                  {canEdit && (
                    <div className="flex w-full items-center gap-2 sm:w-72">
                      <PersonPicker
                        label={
                          selected.head
                            ? t('org.changeHead')
                            : t('org.chooseHead')
                        }
                        people={people}
                        value={null}
                        onChange={(id) => id && changeHead(id)}
                      />
                      {selected.head && (
                        <Button
                          size="sm"
                          variant="light"
                          color="danger"
                          onPress={() => changeHead(null)}
                        >
                          {t('org.remove')}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* members */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-semibold text-gray-800 dark:text-white">
                  <People size="18" color="#596AF4" variant="Bold" />{' '}
                  {t('org.people')}
                  <span className="text-sm font-normal text-gray-400">
                    {members?.length ?? ''}
                  </span>
                </h3>
                <div className="flex items-center gap-3">
                  <Switch
                    color="success"
                    size="sm"
                    isSelected={includeSub}
                    onValueChange={setIncludeSub}
                  >
                    <span className="text-xs">{t('org.includeSubUnits')}</span>
                  </Switch>
                  {canMovePeople && picked.size > 0 && (
                    <Button
                      size="sm"
                      variant="flat"
                      color="primary"
                      onPress={movePicked}
                    >
                      {t('org.moveSelected', { n: picked.size })}
                    </Button>
                  )}
                  {canMovePeople && (
                    <Button
                      size="sm"
                      color="primary"
                      className="bg-indigo-600"
                      startContent={<UserAdd size={16} color="currentColor" />}
                      onPress={() => setAddTo(selected)}
                    >
                      {t('org.pm.addPeople')}
                    </Button>
                  )}
                </div>
              </div>
              <div className="mt-2 divide-y divide-gray-50 dark:divide-gray-800">
                {members === null ? (
                  <PanelSkeleton rows={3} bare className="py-3" />
                ) : members.length === 0 ? (
                  <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-gray-200 py-8 text-center dark:border-gray-700">
                    <UserOctagon size="28" color="#9CA3AF" />
                    <div>
                      <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
                        {t('org.pm.emptyAdd')}
                      </p>
                      {canMovePeople && (
                        <p className="mt-0.5 text-xs text-gray-400">
                          {t('org.nobodyHint')}
                        </p>
                      )}
                    </div>
                    {canMovePeople && (
                      <Button
                        size="sm"
                        color="primary"
                        className="bg-indigo-600"
                        startContent={
                          <UserAdd size={16} color="currentColor" />
                        }
                        onPress={() => setAddTo(selected)}
                      >
                        {t('org.pm.addPeople')}
                      </Button>
                    )}
                  </div>
                ) : (
                  members.map((p) => (
                    <PersonRow
                      key={p.id}
                      person={p}
                      draggable={canMovePeople}
                      showUnit={includeSub && p.unitId !== selected.id}
                      actions={
                        <>
                          {canEdit && !p.isHead && (
                            <Tooltip content={t('org.makeHead')}>
                              <Button
                                isIconOnly
                                size="sm"
                                variant="light"
                                aria-label="Make head"
                                onPress={() => changeHead(p.id)}
                              >
                                <Crown1 size="16" color="#F59E0B" />
                              </Button>
                            </Tooltip>
                          )}
                          {canMovePeople && (
                            <Tooltip content={t('org.pm.moveTo')}>
                              <Button
                                isIconOnly
                                size="sm"
                                variant="light"
                                aria-label="Move to"
                                onPress={() => setMoveIds([p.id])}
                              >
                                <ArrowSwapHorizontal
                                  size="16"
                                  color="#4F46E5"
                                />
                              </Button>
                            </Tooltip>
                          )}
                          {canMovePeople && (
                            <Tooltip content={t('org.assignmentTip')}>
                              <Button
                                isIconOnly
                                size="sm"
                                variant="light"
                                aria-label="Assignment"
                                onPress={() => setAssignFor(p.id)}
                              >
                                <Briefcase size="16" color="#596AF4" />
                              </Button>
                            </Tooltip>
                          )}
                        </>
                      }
                    />
                  ))
                )}
              </div>
            </div>
          )}
        </section>

        {/* ------------------------------------------------ people */}
        <section className="flex min-h-[420px] flex-col rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900 xl:col-span-2 xl:max-h-[480px] min-[1800px]:col-span-1 min-[1800px]:h-[calc(100vh-230px)] min-[1800px]:max-h-none">
          <div className="border-b border-gray-100 px-4 py-3 dark:border-gray-800">
            <p className="text-sm font-semibold text-gray-800 dark:text-white">
              {t('org.employees')}
            </p>
            <p className="text-[11px] text-gray-500">
              {canMovePeople
                ? t('org.employeesDragHint')
                : t('org.employeesView')}
            </p>
          </div>
          <div className="space-y-2 px-3 pt-3">
            <Input
              size="sm"
              placeholder={t('org.searchPeople')}
              value={peopleQuery}
              onValueChange={setPeopleQuery}
              isClearable
              onClear={() => setPeopleQuery('')}
              startContent={<SearchNormal1 size="14" color="#9CA3AF" />}
            />
            <div className="flex items-center justify-between">
              <Switch
                color="success"
                size="sm"
                isSelected={onlyUnassigned}
                onValueChange={setOnlyUnassigned}
              >
                <span className="text-xs">
                  {t('org.notInUnitCount', { n: tree.unassignedCount })}
                </span>
              </Switch>
              {picked.size > 0 && (
                <button
                  type="button"
                  className="text-xs text-[#596AF4]"
                  onClick={() => setPicked(new Set())}
                >
                  {t('org.clear', { n: picked.size })}
                </button>
              )}
            </div>
          </div>
          <div className="mt-2 flex-1 overflow-y-auto px-2 pb-3">
            {shownPeople.map((p) => (
              <PersonRow
                key={p.id}
                person={p}
                compact
                draggable={canMovePeople}
                showUnit
                checkbox={
                  canMovePeople ? (
                    <Checkbox
                      size="sm"
                      isSelected={picked.has(p.id)}
                      onValueChange={(v) =>
                        setPicked((s) => {
                          const n = new Set(s);
                          v ? n.add(p.id) : n.delete(p.id);
                          return n;
                        })
                      }
                      aria-label={`Select ${p.name}`}
                    />
                  ) : undefined
                }
                actions={
                  canMovePeople ? (
                    <>
                      <Tooltip content={t('org.pm.moveTo')} delay={300}>
                        <Button
                          isIconOnly
                          size="sm"
                          variant="light"
                          aria-label="Move to"
                          onPress={() => setMoveIds([p.id])}
                        >
                          <ArrowSwapHorizontal size="15" color="#4F46E5" />
                        </Button>
                      </Tooltip>
                      <Tooltip content={t('org.assignmentTip')} delay={300}>
                        <Button
                          isIconOnly
                          size="sm"
                          variant="light"
                          aria-label="Assignment"
                          onPress={() => setAssignFor(p.id)}
                        >
                          <Briefcase size="14" color="#596AF4" />
                        </Button>
                      </Tooltip>
                    </>
                  ) : undefined
                }
                dimmed={
                  dragging?.startsWith('person:') &&
                  draggedPeople(dragging).includes(p.id)
                }
              />
            ))}
            {shownPeople.length === 0 && (
              <p className="py-6 text-center text-xs text-gray-400">
                {t('org.noMatch')}
              </p>
            )}
          </div>
          {canMovePeople && picked.size > 0 && (
            <div className="flex items-center gap-2 border-t border-gray-100 bg-indigo-50/70 px-3 py-2.5 dark:border-gray-800 dark:bg-indigo-500/10">
              <span className="flex-1 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                {t('org.pm.bulkBar', { n: picked.size })}
              </span>
              <Button
                size="sm"
                variant="light"
                onPress={() => setPicked(new Set())}
              >
                {t('common.cancel')}
              </Button>
              <Button
                size="sm"
                color="primary"
                className="bg-indigo-600"
                startContent={
                  <ArrowSwapHorizontal size={15} color="currentColor" />
                }
                onPress={() => setMoveIds(Array.from(picked))}
              >
                {t('org.pm.moveTo')}
              </Button>
            </div>
          )}
        </section>
      </div>

      <DragOverlay dropAnimation={null}>
        {draggedUnit ? (
          <div className="flex items-center gap-2 rounded-lg border border-[#596AF4] bg-white px-3 py-2 shadow-lg">
            <UnitTypeBadge
              type={draggedUnit.type}
              label={draggedUnit.typeLabel}
            />
            <span className="text-sm font-medium">{draggedUnit.name}</span>
          </div>
        ) : draggedPerson ? (
          <div className="flex items-center gap-2 rounded-full border border-[#596AF4] bg-white py-1 pl-1 pr-3 shadow-lg">
            <PersonAvatar
              name={draggedPerson.name}
              photo={draggedPerson.photo}
              size={26}
            />
            <span className="text-sm font-medium">
              {draggedCount > 1
                ? `${draggedPerson.name} +${draggedCount - 1}`
                : draggedPerson.name}
            </span>
          </div>
        ) : null}
      </DragOverlay>

      <UnitDialog
        isOpen={!!dialog}
        onClose={() => setDialog(null)}
        unit={dialog?.unit || null}
        parentId={dialog?.parentId}
        units={units}
        people={people}
        onSaved={(id) => {
          if (dialog?.parentId)
            setExpanded((s) => new Set(s).add(dialog.parentId!));
          setSelectedId(id);
          refresh();
        }}
      />
      <AddPeopleDialog
        unit={addTo}
        people={people}
        onClose={() => setAddTo(null)}
        onDone={refresh}
      />
      <MoveToUnitDialog
        personIds={moveIds}
        people={people}
        units={units}
        onClose={() => setMoveIds(null)}
        onDone={() => {
          setPicked(new Set());
          refresh();
        }}
      />
      <AssignmentDialog
        userId={assignFor}
        onClose={() => setAssignFor(null)}
        units={units}
        people={people}
        onSaved={refresh}
      />
    </DndContext>
  );
}

// ---------------------------------------------------------------- tree node

function TreeNode({
  unit,
  depth,
  childrenOf,
  expanded,
  toggle,
  visible,
  selectedId,
  onSelect,
  canDrag,
  indicator,
  dragging
}: {
  unit: OrgUnit;
  depth: number;
  childrenOf: Map<number | null, OrgUnit[]>;
  expanded: Set<number>;
  toggle: (id: number) => void;
  visible: Set<number> | null;
  selectedId: number | null;
  onSelect: (id: number) => void;
  canDrag: boolean;
  indicator: Indicator;
  dragging: string | null;
}) {
  const { t } = useI18n();
  const id = `unit:${unit.id}`;
  const drag = useDraggable({ id, disabled: !canDrag });
  const drop = useDroppable({ id });
  if (visible && !visible.has(unit.id)) return null;
  const kids = childrenOf.get(unit.id) || [];
  const open = visible ? true : expanded.has(unit.id);
  const isOver = indicator?.overId === id && dragging !== id;
  const pos = isOver ? indicator!.pos : null;
  const personDrag = dragging?.startsWith('person:');

  return (
    <div>
      <div
        ref={(el) => {
          drag.setNodeRef(el);
          drop.setNodeRef(el);
        }}
        {...drag.attributes}
        {...drag.listeners}
        onClick={() => onSelect(unit.id)}
        className={`group relative flex cursor-pointer select-none items-center gap-1.5 rounded-lg py-1.5 pr-2 text-sm transition ${
          selectedId === unit.id
            ? 'bg-[#E5F2FF] dark:bg-gray-800'
            : 'hover:bg-gray-50 dark:hover:bg-gray-800/60'
        } ${drag.isDragging ? 'opacity-40' : ''} ${
          pos === 'inside'
            ? personDrag
              ? 'bg-green-50 ring-2 ring-green-400'
              : 'ring-2 ring-[#596AF4]'
            : ''
        } ${!unit.active ? 'opacity-60' : ''}`}
        style={{ paddingLeft: 6 + depth * 16 }}
      >
        {pos === 'before' && (
          <span className="absolute -top-px left-2 right-2 h-0.5 rounded bg-[#596AF4]" />
        )}
        {pos === 'after' && (
          <span className="absolute -bottom-px left-2 right-2 h-0.5 rounded bg-[#596AF4]" />
        )}
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            toggle(unit.id);
          }}
          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-gray-200 ${
            kids.length ? '' : 'invisible'
          }`}
          aria-label={open ? 'Collapse' : 'Expand'}
        >
          {open ? (
            <ArrowDown2 size="12" color="#6B7280" />
          ) : (
            <ArrowRight2 size="12" color="#6B7280" />
          )}
        </button>
        <span title={t(`org.type.${unit.type}`)} className="flex">
          <UnitTypeIcon type={unit.type} size={13} boxed />
        </span>
        <span className="min-w-0 flex-1 truncate font-medium text-gray-700 dark:text-gray-200">
          {unit.name}
        </span>
        {unit.head && (
          <Tooltip content={`${t('org.head')}: ${unit.head.name}`} delay={400}>
            <span>
              <PersonAvatar
                name={unit.head.name}
                photo={unit.head.photo}
                size={20}
              />
            </span>
          </Tooltip>
        )}
        <span className="min-w-[22px] rounded-full bg-gray-100 px-1.5 text-center text-[11px] text-gray-500 dark:bg-gray-800">
          {unit.totalCount}
        </span>
      </div>
      {open && kids.length > 0 && (
        <div className="relative">
          <span
            className="absolute bottom-2 top-0 w-px bg-gray-100 dark:bg-gray-800"
            style={{ left: 15 + depth * 16 }}
          />
          {kids.map((k) => (
            <TreeNode
              key={k.id}
              unit={k}
              depth={depth + 1}
              childrenOf={childrenOf}
              expanded={expanded}
              toggle={toggle}
              visible={visible}
              selectedId={selectedId}
              onSelect={onSelect}
              canDrag={canDrag}
              indicator={indicator}
              dragging={dragging}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function RootDrop({ active }: { active: boolean }) {
  const { t } = useI18n();
  const { setNodeRef } = useDroppable({ id: 'root' });
  return (
    <div
      ref={setNodeRef}
      className={`mx-1 mt-2 rounded-lg border-2 border-dashed px-3 py-3 text-center text-xs ${
        active
          ? 'border-[#596AF4] bg-[#E5F2FF] text-[#596AF4]'
          : 'border-gray-200 text-gray-400'
      }`}
    >
      {t('org.dropRoot')}
    </div>
  );
}

// ---------------------------------------------------------------- people rows

function PersonRow({
  person,
  draggable,
  showUnit,
  actions,
  checkbox,
  compact,
  dimmed
}: {
  person: Person;
  draggable: boolean;
  showUnit?: boolean;
  actions?: React.ReactNode;
  checkbox?: React.ReactNode;
  compact?: boolean;
  dimmed?: boolean;
}) {
  const { t } = useI18n();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `person:${person.id}`,
    disabled: !draggable
  });
  return (
    <div
      className={`flex items-center gap-2 rounded-lg ${
        compact ? 'px-1.5 py-1.5' : 'px-2 py-2.5'
      } hover:bg-gray-50 dark:hover:bg-gray-800/60 ${
        isDragging || dimmed ? 'opacity-40' : ''
      }`}
    >
      {checkbox}
      <div
        ref={setNodeRef}
        {...attributes}
        {...listeners}
        className={`flex min-w-0 flex-1 items-center gap-2 ${
          draggable ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <PersonAvatar
          name={person.name}
          photo={person.photo}
          size={compact ? 28 : 34}
        />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 truncate text-sm font-medium text-gray-800 dark:text-gray-100">
            <span className="truncate">{person.name}</span>
            {person.isHead && (
              <Crown1 size="13" color="#F59E0B" variant="Bold" />
            )}
          </p>
          <p className="truncate text-[11px] text-gray-500">
            {[
              person.position,
              showUnit ? person.unitName || t('org.notInUnit') : null
            ]
              .filter(Boolean)
              .join(' · ') || person.loginId}
          </p>
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center">{actions}</div>}
    </div>
  );
}

// ---------------------------------------------------------------- bits

function MiniStat({
  label,
  value,
  hint,
  warn
}: {
  label: string;
  value: number;
  hint?: string;
  warn?: boolean;
}) {
  return (
    <div className="rounded-xl bg-gray-50 px-3 py-2.5 dark:bg-gray-800/60">
      <p className="text-[11px] text-gray-500">{label}</p>
      <p
        className={`text-lg font-bold ${
          warn ? 'text-amber-600' : 'text-gray-800 dark:text-white'
        }`}
      >
        {value}
      </p>
      {hint && <p className="text-[10px] text-gray-400">{hint}</p>}
    </div>
  );
}

function Breadcrumb({
  unit,
  byId,
  onSelect
}: {
  unit: OrgUnit;
  byId: Map<number, OrgUnit>;
  onSelect: (id: number) => void;
}) {
  const chain: OrgUnit[] = [];
  let cur = unit.parentId ? byId.get(unit.parentId) : undefined;
  const seen = new Set<number>();
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    chain.unshift(cur);
    cur = cur.parentId ? byId.get(cur.parentId) : undefined;
  }
  if (!chain.length) return null;
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-gray-500">
      {chain.map((c) => (
        <React.Fragment key={c.id}>
          <button
            type="button"
            className="hover:text-[#596AF4] hover:underline"
            onClick={() => onSelect(c.id)}
          >
            {c.name}
          </button>
          <ArrowRight2 size="10" color="#9CA3AF" />
        </React.Fragment>
      ))}
      <span className="text-gray-700 dark:text-gray-300">{unit.name}</span>
    </div>
  );
}

function CompanyPanel({
  tree,
  childrenOf,
  onSelect,
  canEdit,
  onAdd
}: {
  tree: OrgTree;
  childrenOf: Map<number | null, OrgUnit[]>;
  onSelect: (id: number) => void;
  canEdit: boolean;
  onAdd: () => void;
}) {
  const { t } = useI18n();
  const top = childrenOf.get(null) || [];
  return (
    <div className="p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">
        {t('org.company')}
      </p>
      <h2 className="text-xl font-bold text-gray-800 dark:text-white">
        {tree.company.name}
      </h2>
      <p className="text-sm text-gray-500">
        {t('org.unitsPeople', { u: tree.units.length, p: tree.employeeCount })}
        {tree.unassignedCount > 0 && (
          <span className="text-amber-600">
            {' '}
            · {t('org.notInUnitN', { n: tree.unassignedCount })}
          </span>
        )}
      </p>
      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
        {top.map((u) => (
          <button
            key={u.id}
            type="button"
            onClick={() => onSelect(u.id)}
            className="rounded-xl border border-gray-100 p-4 text-left transition hover:border-[#596AF4] hover:shadow-sm dark:border-gray-800"
            style={{ borderLeft: `4px solid ${UNIT_ACCENT[u.type]}` }}
          >
            <div className="flex items-start gap-2.5">
              <UnitTypeIcon type={u.type} size={18} boxed />
              <div className="min-w-0 flex-1">
                <p
                  className="truncate font-semibold text-gray-800 dark:text-white"
                  title={u.name}
                >
                  {u.name}
                </p>
                <div className="mt-1">
                  <UnitTypeBadge type={u.type} label={u.typeLabel} />
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs text-gray-500">
              {u.head ? (
                <>
                  <PersonAvatar
                    name={u.head.name}
                    photo={u.head.photo}
                    size={20}
                  />
                  <span className="truncate">{u.head.name}</span>
                </>
              ) : (
                <span className="text-amber-600">{t('org.noHead')}</span>
              )}
            </div>
            <p className="mt-2 text-xs text-gray-400">
              {t('org.peopleSub', { p: u.totalCount, s: u.childCount })}
            </p>
          </button>
        ))}
        {canEdit && (
          <button
            type="button"
            onClick={onAdd}
            className="flex min-h-[110px] items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-200 text-sm text-gray-500 hover:border-[#596AF4] hover:text-[#596AF4]"
          >
            <Add size="18" color="currentColor" /> {t('org.addUnit')}
          </button>
        )}
      </div>
    </div>
  );
}
