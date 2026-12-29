'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DndContext,
  DragEndEvent,
  DragMoveEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors
} from '@dnd-kit/core';
import { Checkbox, Chip, Switch, Tooltip } from '@nextui-org/react';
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
  HambergerMenu,
  People,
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
  UnitTypeIcon,
  useOrgDndA11y
} from '@/features/org/components/common';
import UnitDialog from '@/features/org/components/UnitDialog';
import AssignmentDialog from '@/features/org/components/AssignmentDialog';
import {
  AddPeopleDialog,
  MoveToUnitDialog
} from '@/features/org/components/PeopleDialogs';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { PanelSkeleton } from '@/components/ui/skeletons';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { SearchBox } from '@/components/lists/RequestFilters';

const PANEL = 'rounded-2xl border border-border bg-background';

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
      toast.error(errorMessage(e, t('empxOrg.loadOrgFailed')));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // keyboard: focus a drag handle (unit) or a person, Space/Enter to pick up, arrows, Space/Enter to drop
    useSensor(KeyboardSensor)
  );
  const nameOf = useCallback(
    (id: string) => {
      if (id === 'root') return t('empxOrg.topLevel');
      const [kind, raw] = id.split(':');
      const n = Number(raw);
      if (kind === 'unit') return byId.get(n)?.name || '';
      return people.find((p) => p.id === n)?.name || '';
    },
    [t, byId, people]
  );
  const accessibility = useOrgDndA11y(nameOf);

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
          (names.length === 1
            ? t('org.pm.movedOne', { name: names[0] || '', unit: target.name })
            : t('org.pm.movedMany', { n: names.length, unit: target.name })) +
            (target.head
              ? ` · ${t('org.pm.reportTo', { name: target.head.name })}`
              : '')
        );
        setPicked(new Set());
        await refresh();
      } catch (err) {
        toast.error(errorMessage(err, t('empxOrg.moveFailed')));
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
        return toast.error(t('org.chartIntoOwn'));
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
      toast.success(t('empxOrg.unitMoved', { name: unit.name }));
      loadMembers();
    } catch (err) {
      toast.error(errorMessage(err, t('empxOrg.moveUnitFailed')));
    }
  };

  // ------------------------------------------------------------ actions
  const remove = async (u: OrgUnit) => {
    if (!(await confirmAction(t('org.deleteConfirm', { name: u.name }))))
      return;
    try {
      await deleteUnit(u.id);
      toast.success(t('empxOrg.unitDeleted'));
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
        userId ? t('empxOrg.headUpdated') : t('empxOrg.headRemoved')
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
      toast.success(
        t('org.pm.movedMany', { n: picked.size, unit: selected.name })
      );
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
      accessibility={accessibility}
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
        <section
          className={`${PANEL} flex min-h-[420px] min-w-0 flex-col xl:h-[calc(100vh-230px)]`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              aria-current={selectedId === null ? 'true' : undefined}
              className="flex min-h-10 min-w-0 items-center gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-text">
                <Buildings2 size="16" color="currentColor" variant="Bold" />
              </span>
              <span className="min-w-0">
                <span className="block break-words text-sm font-semibold text-foreground">
                  {tree.company.name}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {t('org.unitsPeople', {
                    u: units.length,
                    p: tree.employeeCount
                  })}
                </span>
              </span>
            </button>
            {canEdit && (
              <IconButton
                label={t('org.addUnit')}
                variant="secondary"
                className="shrink-0 text-primary-text"
                onClick={() => setDialog({ unit: null, parentId: selectedId })}
                icon={<Add size="20" color="currentColor" />}
              />
            )}
          </div>
          <div className="px-3 pt-3">
            <SearchBox
              value={search}
              onChange={setSearch}
              placeholder={t('org.findUnit')}
            />
            {canEdit && (
              <p className="mt-2 px-1 text-xs text-muted-foreground">
                {t('org.dragHint')}
              </p>
            )}
          </div>
          <div className="flex-1 overflow-y-auto px-2 py-2">
            {units.length === 0 ? (
              <EmptyState
                icon={<Element3 size="28" color="currentColor" />}
                title={t('org.noUnits')}
                hint={t('org.noUnitsHint')}
              />
            ) : (
              <ul role="list" aria-label={t('empxOrg.unitTree')}>
                {(childrenOf.get(null) || []).map((u) => (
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
                ))}
              </ul>
            )}
            {canEdit && dragging?.startsWith('unit:') && (
              <RootDrop active={indicator?.overId === 'root'} />
            )}
          </div>
        </section>

        {/* ------------------------------------------------ details */}
        <section
          className={`${PANEL} min-h-[420px] min-w-0 xl:h-[calc(100vh-230px)] xl:overflow-y-auto`}
          aria-live="polite"
        >
          {!selected ? (
            <CompanyPanel
              tree={tree}
              childrenOf={childrenOf}
              onSelect={setSelectedId}
              canEdit={canEdit}
              onAdd={() => setDialog({ unit: null, parentId: null })}
            />
          ) : (
            <div className="p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <UnitTypeBadge
                      type={selected.type}
                      label={selected.typeLabel}
                    />
                    {!selected.active && (
                      <Chip size="sm" variant="flat">
                        {t('org.inactive')}
                      </Chip>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {selected.code}
                    </span>
                  </div>
                  <h2 className="mt-1 break-words text-xl font-bold text-foreground">
                    {selected.name}
                  </h2>
                  <Breadcrumb
                    unit={selected}
                    byId={byId}
                    onSelect={setSelectedId}
                  />
                  {selected.description && (
                    <p className="mt-1 text-sm text-muted-foreground">
                      {selected.description}
                    </p>
                  )}
                </div>
                {canEdit && (
                  <div className="flex flex-wrap gap-1">
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setDialog({ unit: null, parentId: selected.id })
                      }
                    >
                      <Add size="18" color="currentColor" aria-hidden />
                      {t('org.subUnit')}
                    </Button>
                    <IconButton
                      label={t('org.editUnit', { name: selected.name })}
                      variant="secondary"
                      onClick={() => setDialog({ unit: selected })}
                      icon={<Edit2 size="18" color="currentColor" />}
                    />
                    <IconButton
                      label={t('common.delete')}
                      variant="danger"
                      onClick={() => remove(selected)}
                      icon={<Trash size="18" color="currentColor" />}
                    />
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
              <div className="mt-4 rounded-2xl border border-border p-4">
                <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase text-muted-foreground">
                  <Crown1
                    size="14"
                    color="currentColor"
                    variant="Bold"
                    className="text-warning-text"
                    aria-hidden
                  />{' '}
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
                        <p className="break-words font-medium text-foreground">
                          {selected.head.name}
                        </p>
                        <p className="break-words text-xs text-muted-foreground">
                          {selected.head.position || t('org.head')}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="flex-1 text-sm text-warning-text">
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
                          variant="danger-outline"
                          className="shrink-0"
                          onClick={() => changeHead(null)}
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
                <h3 className="flex items-center gap-2 font-semibold text-foreground">
                  <People
                    size="18"
                    color="currentColor"
                    variant="Bold"
                    className="text-primary-text"
                    aria-hidden
                  />{' '}
                  {t('org.people')}
                  <span className="text-sm font-normal tabular-nums text-muted-foreground">
                    {members?.length ?? ''}
                  </span>
                </h3>
                <div className="flex flex-wrap items-center gap-3">
                  <Switch
                    color="primary"
                    size="sm"
                    isSelected={includeSub}
                    onValueChange={setIncludeSub}
                  >
                    <span className="text-sm">{t('org.includeSubUnits')}</span>
                  </Switch>
                  {canMovePeople && picked.size > 0 && (
                    <Button variant="secondary" onClick={movePicked}>
                      {t('org.moveSelected', { n: picked.size })}
                    </Button>
                  )}
                  {canMovePeople && (
                    <Button onClick={() => setAddTo(selected)}>
                      <UserAdd size={18} color="currentColor" aria-hidden />
                      {t('org.pm.addPeople')}
                    </Button>
                  )}
                </div>
              </div>
              <div className="mt-2 divide-y divide-border">
                {members === null ? (
                  <PanelSkeleton rows={3} bare className="py-3" />
                ) : members.length === 0 ? (
                  <EmptyState
                    icon={<UserOctagon size="28" color="currentColor" />}
                    title={t('org.pm.emptyAdd')}
                    hint={canMovePeople ? t('org.nobodyHint') : undefined}
                    action={
                      canMovePeople ? (
                        <Button onClick={() => setAddTo(selected)}>
                          <UserAdd size={18} color="currentColor" aria-hidden />
                          {t('org.pm.addPeople')}
                        </Button>
                      ) : undefined
                    }
                  />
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
                            <IconButton
                              label={t('org.makeHead')}
                              className="text-warning-text"
                              onClick={() => changeHead(p.id)}
                              icon={<Crown1 size="18" color="currentColor" />}
                            />
                          )}
                          {canMovePeople && (
                            <IconButton
                              label={t('org.pm.moveTo')}
                              onClick={() => setMoveIds([p.id])}
                              icon={
                                <ArrowSwapHorizontal
                                  size="18"
                                  color="currentColor"
                                />
                              }
                            />
                          )}
                          {canMovePeople && (
                            <IconButton
                              label={t('org.assignmentTip')}
                              onClick={() => setAssignFor(p.id)}
                              icon={
                                <Briefcase size="18" color="currentColor" />
                              }
                            />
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
        <section
          className={`${PANEL} flex min-h-[420px] min-w-0 flex-col xl:col-span-2 xl:max-h-[480px] min-[1800px]:col-span-1 min-[1800px]:h-[calc(100vh-230px)] min-[1800px]:max-h-none`}
        >
          <div className="border-b border-border px-4 py-3">
            <h3 className="text-sm font-semibold text-foreground">
              {t('org.employees')}
            </h3>
            <p className="text-xs text-muted-foreground">
              {canMovePeople
                ? t('org.employeesDragHint')
                : t('org.employeesView')}
            </p>
          </div>
          <div className="space-y-2 px-3 pt-3">
            <SearchBox
              value={peopleQuery}
              onChange={setPeopleQuery}
              placeholder={t('org.searchPeople')}
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Switch
                color="primary"
                size="sm"
                isSelected={onlyUnassigned}
                onValueChange={setOnlyUnassigned}
              >
                <span className="text-sm">
                  {t('org.notInUnitCount', { n: tree.unassignedCount })}
                </span>
              </Switch>
              {picked.size > 0 && (
                <button
                  type="button"
                  className="min-h-10 rounded-lg px-2 text-sm font-medium text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
                      aria-label={t('empxOrg.selectPerson', { name: p.name })}
                    />
                  ) : undefined
                }
                actions={
                  canMovePeople ? (
                    <>
                      <IconButton
                        label={t('org.pm.moveTo')}
                        onClick={() => setMoveIds([p.id])}
                        icon={
                          <ArrowSwapHorizontal size="18" color="currentColor" />
                        }
                      />
                      <IconButton
                        label={t('org.assignmentTip')}
                        onClick={() => setAssignFor(p.id)}
                        icon={<Briefcase size="18" color="currentColor" />}
                      />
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
              <p className="py-6 text-center text-sm text-muted-foreground">
                {t('org.noMatch')}
              </p>
            )}
          </div>
          {canMovePeople && picked.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-b-2xl border-t border-border bg-primary-soft px-3 py-2.5">
              <span className="flex-1 text-sm font-semibold text-primary-text">
                {t('org.pm.bulkBar', { n: picked.size })}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setPicked(new Set())}
              >
                {t('common.cancel')}
              </Button>
              <Button size="sm" onClick={() => setMoveIds(Array.from(picked))}>
                <ArrowSwapHorizontal
                  size={16}
                  color="currentColor"
                  aria-hidden
                />
                {t('org.pm.moveTo')}
              </Button>
            </div>
          )}
        </section>
      </div>

      <DragOverlay dropAnimation={null}>
        {draggedUnit ? (
          <div className="flex items-center gap-2 rounded-lg border border-primary bg-background px-3 py-2 shadow-lg">
            <UnitTypeBadge
              type={draggedUnit.type}
              label={draggedUnit.typeLabel}
            />
            <span className="text-sm font-medium text-foreground">
              {draggedUnit.name}
            </span>
          </div>
        ) : draggedPerson ? (
          <div className="flex items-center gap-2 rounded-full border border-primary bg-background py-1 pl-1 pr-3 shadow-lg">
            <PersonAvatar
              name={draggedPerson.name}
              photo={draggedPerson.photo}
              size={26}
            />
            <span className="text-sm font-medium text-foreground">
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
  const isSelected = selectedId === unit.id;

  return (
    <li>
      {/* The row is the drag source (pointer) and drop target. Keyboard: the name button selects,
          the arrow button expands/collapses, the grip button picks the unit up (KeyboardSensor). */}
      <div
        ref={(el) => {
          drag.setNodeRef(el);
          drop.setNodeRef(el);
        }}
        {...drag.listeners}
        className={`group relative flex select-none items-center gap-1 rounded-lg py-0.5 pr-1 text-sm transition-colors duration-150 ${
          isSelected
            ? 'bg-primary-soft'
            : 'hover:bg-gray-50 dark:hover:bg-white/5'
        } ${drag.isDragging ? 'opacity-40' : ''} ${
          pos === 'inside'
            ? personDrag
              ? 'bg-success-soft ring-2 ring-green-500'
              : 'ring-2 ring-primary'
            : ''
        } ${!unit.active ? 'opacity-60' : ''}`}
        style={{ paddingLeft: 2 + depth * 16 }}
      >
        {pos === 'before' && (
          <span className="absolute -top-px left-2 right-2 h-0.5 rounded bg-primary" />
        )}
        {pos === 'after' && (
          <span className="absolute -bottom-px left-2 right-2 h-0.5 rounded bg-primary" />
        )}
        {kids.length ? (
          <IconButton
            size="sm"
            tooltip={false}
            label={t(open ? 'empxOrg.collapse' : 'empxOrg.expand', {
              name: unit.name
            })}
            aria-expanded={open}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              toggle(unit.id);
            }}
            className="relative z-10 shrink-0"
            icon={
              open ? (
                <ArrowDown2 size="14" color="currentColor" />
              ) : (
                <ArrowRight2 size="14" color="currentColor" />
              )
            }
          />
        ) : (
          <span aria-hidden className="h-8 w-8 shrink-0" />
        )}
        <span title={t(`org.type.${unit.type}`)} className="flex shrink-0">
          <UnitTypeIcon type={unit.type} size={13} boxed />
        </span>
        {/* stretched: a click anywhere on the row selects */}
        <button
          type="button"
          onClick={() => onSelect(unit.id)}
          aria-current={isSelected ? 'true' : undefined}
          className={`min-h-10 min-w-0 flex-1 rounded-lg px-1 text-left after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring ${
            isSelected
              ? 'font-semibold text-primary-text'
              : 'font-medium text-secondary-fg'
          }`}
        >
          <span className="line-clamp-2 break-words">{unit.name}</span>
        </button>
        {unit.head && (
          <Tooltip content={`${t('org.head')}: ${unit.head.name}`} delay={400}>
            <span className="relative z-10 shrink-0">
              <PersonAvatar
                name={unit.head.name}
                photo={unit.head.photo}
                size={22}
              />
            </span>
          </Tooltip>
        )}
        <span className="min-w-[24px] shrink-0 rounded-full bg-gray-100 px-1.5 text-center text-xs tabular-nums text-secondary-fg dark:bg-white/10">
          {unit.totalCount}
        </span>
        {canDrag && (
          <button
            type="button"
            ref={drag.setActivatorNodeRef}
            {...drag.attributes}
            aria-label={t('empxOrg.dragUnit', { name: unit.name })}
            className="relative z-10 flex h-8 w-8 shrink-0 cursor-grab items-center justify-center rounded-lg text-muted-foreground opacity-100 transition-opacity hover:bg-gray-100 hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing dark:hover:bg-white/10 xl:opacity-0 xl:group-hover:opacity-100"
          >
            <HambergerMenu size="16" color="currentColor" aria-hidden />
          </button>
        )}
      </div>
      {open && kids.length > 0 && (
        <div className="relative">
          <span
            aria-hidden
            className="absolute bottom-2 top-0 w-px bg-border"
            style={{ left: 17 + depth * 16 }}
          />
          <ul role="list">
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
          </ul>
        </div>
      )}
    </li>
  );
}

function RootDrop({ active }: { active: boolean }) {
  const { t } = useI18n();
  const { setNodeRef } = useDroppable({ id: 'root' });
  return (
    <div
      ref={setNodeRef}
      className={`mx-1 mt-2 rounded-lg border-2 border-dashed px-3 py-3 text-center text-sm ${
        active
          ? 'border-primary bg-primary-soft text-primary-text'
          : 'border-border text-muted-foreground'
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
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } =
    useDraggable({
      id: `person:${person.id}`,
      disabled: !draggable
    });
  return (
    <div
      className={`flex items-center gap-2 rounded-lg ${
        compact ? 'px-1.5 py-1' : 'px-2 py-2'
      } hover:bg-gray-50 dark:hover:bg-white/5 ${
        isDragging || dimmed ? 'opacity-40' : ''
      }`}
    >
      {checkbox}
      <div
        ref={(el) => {
          setNodeRef(el);
          setActivatorNodeRef(el);
        }}
        {...(draggable ? attributes : {})}
        {...listeners}
        className={`flex min-w-0 flex-1 items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
          draggable ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        <PersonAvatar
          name={person.name}
          photo={person.photo}
          size={compact ? 28 : 34}
        />
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <span className="break-words">{person.name}</span>
            {person.isHead && (
              <Crown1
                size="14"
                color="currentColor"
                variant="Bold"
                className="shrink-0 text-warning-text"
                aria-label={t('org.head')}
              />
            )}
          </p>
          <p className="break-words text-xs text-muted-foreground">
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
    <div className="rounded-lg bg-gray-50 px-3 py-2.5 dark:bg-white/5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={`text-lg font-bold tabular-nums ${
          warn ? 'text-warning-text' : 'text-foreground'
        }`}
      >
        {value}
      </p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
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
  const { t } = useI18n();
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
    <nav aria-label={t('ui.breadcrumb')}>
      <ol className="mt-0.5 flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        {chain.map((c) => (
          <li key={c.id} className="flex items-center gap-1">
            <button
              type="button"
              className="rounded py-1 hover:text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => onSelect(c.id)}
            >
              {c.name}
            </button>
            <ArrowRight2 size="12" color="currentColor" aria-hidden />
          </li>
        ))}
        <li aria-current="page" className="text-secondary-fg">
          {unit.name}
        </li>
      </ol>
    </nav>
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
    <div className="p-4 sm:p-5">
      <p className="text-xs font-semibold uppercase text-muted-foreground">
        {t('org.company')}
      </p>
      <h2 className="break-words text-xl font-bold text-foreground">
        {tree.company.name}
      </h2>
      <p className="text-sm text-muted-foreground">
        {t('org.unitsPeople', { u: tree.units.length, p: tree.employeeCount })}
        {tree.unassignedCount > 0 && (
          <span className="text-warning-text">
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
            className="rounded-2xl border border-border p-4 text-left transition-colors duration-150 hover:border-primary hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            style={{ borderLeft: `4px solid ${UNIT_ACCENT[u.type]}` }}
          >
            <div className="flex items-start gap-2.5">
              <UnitTypeIcon type={u.type} size={18} boxed />
              <div className="min-w-0 flex-1">
                <p className="break-words font-semibold text-foreground">
                  {u.name}
                </p>
                <div className="mt-1">
                  <UnitTypeBadge type={u.type} label={u.typeLabel} />
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
              {u.head ? (
                <>
                  <PersonAvatar
                    name={u.head.name}
                    photo={u.head.photo}
                    size={22}
                  />
                  <span className="break-words">{u.head.name}</span>
                </>
              ) : (
                <span className="text-warning-text">{t('org.noHead')}</span>
              )}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {t('org.peopleSub', { p: u.totalCount, s: u.childCount })}
            </p>
          </button>
        ))}
        {canEdit && (
          <button
            type="button"
            onClick={onAdd}
            className="flex min-h-[110px] items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border text-sm font-medium text-muted-foreground transition-colors duration-150 hover:border-primary hover:text-primary-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Add size="18" color="currentColor" aria-hidden />{' '}
            {t('org.addUnit')}
          </button>
        )}
      </div>
    </div>
  );
}
