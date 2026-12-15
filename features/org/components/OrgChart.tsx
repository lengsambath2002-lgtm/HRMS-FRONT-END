'use client';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors
} from '@dnd-kit/core';
import { Button, Switch } from '@nextui-org/react';
import { Add, Buildings2, Minus, Refresh2 } from 'iconsax-react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/features/employees/api/management';
import {
  addUnitMembers,
  ChartNode,
  data,
  mayBeUnder,
  moveUnit,
  orgChart,
  Person,
  UNIT_ACCENT
} from '@/features/org/api/org';
import {
  EmptyState,
  PersonAvatar,
  UnitTypeBadge,
  UnitTypeIcon
} from '@/features/org/components/common';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';

const CHART_CSS = `
        .org-chart ul.oc-children {
          display: flex;
          justify-content: center;
          padding-top: 24px;
          position: relative;
        }
        .org-chart ul.oc-children::before {
          content: '';
          position: absolute;
          top: 0;
          left: 50%;
          height: 24px;
          border-left: 2px solid #d1d5db;
        }
        .org-chart ul.oc-children.oc-top {
          padding-top: 0;
        }
        .org-chart ul.oc-children.oc-top::before {
          display: none;
        }
        .org-chart li.oc-node {
          list-style: none;
          position: relative;
          padding: 24px 8px 0;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .org-chart li.oc-node::before,
        .org-chart li.oc-node::after {
          content: '';
          position: absolute;
          top: 0;
          right: 50%;
          width: 50%;
          height: 24px;
          border-top: 2px solid #d1d5db;
        }
        .org-chart li.oc-node::after {
          right: auto;
          left: 50%;
          border-left: 2px solid #d1d5db;
        }
        .org-chart li.oc-node:only-child::before,
        .org-chart li.oc-node:only-child::after {
          display: none;
        }
        .org-chart li.oc-node:only-child {
          padding-top: 0;
        }
        .org-chart li.oc-node:first-child::before,
        .org-chart li.oc-node:last-child::after {
          border: 0 none;
        }
        .org-chart li.oc-node:last-child::before {
          border-right: 2px solid #d1d5db;
          border-radius: 0 6px 0 0;
        }
        .org-chart li.oc-node:first-child::after {
          border-radius: 6px 0 0 0;
        }
      `;

type Chart = { company: { name: string }; units: ChartNode[] };

/** What a drop would do: ok (allowed), same (nothing changes) or a reason it is not allowed. */
type Verdict = { ok: true } | { ok: false; same?: boolean; reason?: string };

type DnD = {
  dragging: string | null;
  overId: string | null;
  verdict: (activeId: string, overId: string) => Verdict;
  canEdit: boolean;
  canMovePeople: boolean;
};
const DnDCtx = createContext<DnD>({
  dragging: null,
  overId: null,
  verdict: () => ({ ok: false }),
  canEdit: false,
  canMovePeople: false
});

/**
 * Top-down org chart of units with their heads (and people). Editors can drag a unit onto another
 * unit (or onto the company) to move it, and drag people onto a unit to move them there.
 */
export default function OrgChart({
  canEdit = false,
  canMovePeople = false
}: {
  canEdit?: boolean;
  canMovePeople?: boolean;
}) {
  const { t } = useI18n();
  const [chart, setChart] = useState<Chart | null>(null);
  const [withMembers, setWithMembers] = useState(false);
  const [zoom, setZoom] = useState(1);
  // The chart is usually wider than the screen: start zoomed out to fit (not below 40%) and
  // centred on the company, instead of showing its left edge with the company off-screen.
  const viewRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const fitted = useRef(false);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const fitToView = useCallback(() => {
    const view = viewRef.current,
      inner = chartRef.current;
    if (!view || !inner) return;
    // width at 100%: the drawn width divided by the zoom it is drawn at
    const natural =
      inner.getBoundingClientRect().width / (zoomRef.current || 1);
    const room = view.clientWidth - 48; // p-6 on both sides
    const z = Math.max(0.5, Math.min(1, room / natural));
    centre.current = true;
    setZoom(Math.round(z * 100) / 100);
  }, []);
  // centre once the chart is drawn at its new zoom (not before, or it centres the old width)
  const centre = useRef(false);
  useLayoutEffect(() => {
    const view = viewRef.current;
    if (!centre.current || !view) return;
    centre.current = false;
    view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
    view.scrollTop = 0;
  });
  useEffect(() => {
    if (!chart || fitted.current || chart.units.length === 0) return;
    fitted.current = true;
    requestAnimationFrame(fitToView);
  }, [chart, fitToView]);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());
  const [dragging, setDragging] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const load = useCallback(
    (first: boolean) =>
      orgChart(withMembers)
        .then((r) => {
          const c = data<Chart>(r);
          setChart(c);
          if (!first) return;
          // start with three levels open so wide groups stay readable
          const deep = new Set<number>();
          const walk = (n: ChartNode, depth: number) => {
            if (depth >= 2 && n.children.length) deep.add(n.id);
            n.children.forEach((k) => walk(k, depth + 1));
          };
          c.units.forEach((u) => walk(u, 0));
          setCollapsed((prev) => (prev.size ? prev : deep));
        })
        .catch((e) =>
          toast.error(errorMessage(e, 'Could not load the chart.'))
        ),
    [withMembers]
  );

  useEffect(() => {
    setChart(null);
    load(true);
  }, [load]);

  const toggle = (id: number) =>
    setCollapsed((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  // ------------------------------------------------------------ indexes of the tree
  const index = useMemo(() => {
    const unit = new Map<number, ChartNode>();
    const parent = new Map<number, number | null>();
    const person = new Map<number, { p: Person; unitId: number }>();
    const walk = (n: ChartNode, p: number | null) => {
      unit.set(n.id, n);
      parent.set(n.id, p);
      (n.members || []).forEach((m) =>
        person.set(m.id, { p: m, unitId: n.id })
      );
      n.children.forEach((k) => walk(k, n.id));
    };
    chart?.units.forEach((u) => walk(u, null));
    return { unit, parent, person };
  }, [chart]);

  const isInside = (id: number, ancestor: number) => {
    let cur = index.parent.get(id);
    while (cur != null) {
      if (cur === ancestor) return true;
      cur = index.parent.get(cur);
    }
    return false;
  };

  const verdict = (activeId: string, target: string): Verdict => {
    const [kind, raw] = activeId.split(':');
    const id = Number(raw);
    if (kind === 'unit') {
      const u = index.unit.get(id);
      if (!u) return { ok: false };
      if (target === 'root')
        return index.parent.get(id) == null
          ? { ok: false, same: true }
          : { ok: true };
      const to = index.unit.get(Number(target.split(':')[1]));
      if (!to || to.id === id) return { ok: false, same: true };
      if (index.parent.get(id) === to.id) return { ok: false, same: true };
      if (isInside(to.id, id))
        return { ok: false, reason: t('org.chartIntoOwn') };
      if (!mayBeUnder(u.type, to.type)) {
        return {
          ok: false,
          reason: t('org.typeNotUnder', {
            type: t(`org.type.${u.type}`),
            parent: t(`org.type.${to.type}`)
          })
        };
      }
      return { ok: true };
    }
    if (kind === 'person') {
      if (!target.startsWith('unit:')) return { ok: false };
      const to = Number(target.split(':')[1]);
      return index.person.get(id)?.unitId === to
        ? { ok: false, same: true }
        : { ok: true };
    }
    return { ok: false };
  };

  // ------------------------------------------------------------ drag and drop
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );
  const onDragStart = (e: DragStartEvent) => setDragging(String(e.active.id));
  const onDragOver = (e: DragOverEvent) =>
    setOverId(e.over ? String(e.over.id) : null);
  const onDragEnd = async (e: DragEndEvent) => {
    const activeId = String(e.active.id);
    setDragging(null);
    setOverId(null);
    if (!e.over) return;
    const target = String(e.over.id);
    const v = verdict(activeId, target);
    if (!v.ok) {
      if (v.reason) toast.error(v.reason);
      return;
    }
    const id = Number(activeId.split(':')[1]);
    const toId = target === 'root' ? null : Number(target.split(':')[1]);
    try {
      if (activeId.startsWith('unit:')) {
        await moveUnit(id, toId);
        toast.success(
          t('org.chartMoved', {
            name: index.unit.get(id)?.name || '',
            to: toId
              ? index.unit.get(toId)?.name || ''
              : chart?.company.name || ''
          })
        );
      } else {
        await addUnitMembers(toId!, [id]);
        const to = index.unit.get(toId!);
        toast.success(
          t('org.pm.movedOne', {
            name: index.person.get(id)?.p.name || '',
            unit: to?.name || ''
          }) +
            (to?.head
              ? ` · ${t('org.pm.reportTo', { name: to.head.name })}`
              : '')
        );
      }
      if (toId)
        setCollapsed((s) => {
          const n = new Set(s);
          n.delete(toId);
          return n;
        });
      load(false);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not move.'));
    }
  };

  // one top unit that is the company or group itself: no second company box above it
  const topIsCompany =
    chart?.units.length === 1 &&
    (chart.units[0].type === 'COMPANY' || chart.units[0].type === 'GROUP');

  const draggedUnit = dragging?.startsWith('unit:')
    ? index.unit.get(Number(dragging.split(':')[1]))
    : null;
  const draggedPerson = dragging?.startsWith('person:')
    ? index.person.get(Number(dragging.split(':')[1]))?.p
    : null;

  return (
    <div className="rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
        <div className="flex flex-wrap items-center gap-4">
          <Switch
            color="success"
            size="sm"
            isSelected={withMembers}
            onValueChange={setWithMembers}
          >
            <span className="text-sm">{t('org.showPeople')}</span>
          </Switch>
          {(canEdit || canMovePeople) && (
            <span className="text-xs text-gray-400">
              {[
                canEdit && t('org.chartDragUnits'),
                canMovePeople &&
                  t(withMembers ? 'org.chartDragPeople' : 'org.chartShowToDrag')
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Button
            isIconOnly
            size="sm"
            variant="flat"
            aria-label="Zoom out"
            onPress={() => setZoom((z) => Math.max(0.4, z - 0.1))}
          >
            <Minus size="16" color="#374151" />
          </Button>
          <span className="w-12 text-center text-xs text-gray-500">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            isIconOnly
            size="sm"
            variant="flat"
            aria-label="Zoom in"
            onPress={() => setZoom((z) => Math.min(1.6, z + 0.1))}
          >
            <Add size="16" color="#374151" />
          </Button>
          <Button
            isIconOnly
            size="sm"
            variant="flat"
            aria-label="Reset"
            onPress={() => {
              setCollapsed(new Set());
              requestAnimationFrame(fitToView);
            }}
          >
            <Refresh2 size="16" color="#374151" />
          </Button>
        </div>
      </div>
      <DndContext
        sensors={sensors}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setDragging(null);
          setOverId(null);
        }}
      >
        <DnDCtx.Provider
          value={{
            dragging,
            overId,
            verdict,
            canEdit,
            canMovePeople: canMovePeople && withMembers
          }}
        >
          <div
            ref={viewRef}
            className="overflow-auto p-6"
            style={{ maxHeight: 'calc(100vh - 260px)' }}
          >
            {!chart ? (
              // a top unit with three units under it
              <Loading className="flex flex-col items-center gap-10 py-6">
                <Skeleton className="h-20 w-56 rounded-2xl" />
                <div className="flex gap-6">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-20 w-48 rounded-2xl" />
                  ))}
                </div>
              </Loading>
            ) : chart.units.length === 0 ? (
              <EmptyState
                title={t('org.noUnits')}
                hint={t('org.chartEmptyHint')}
              />
            ) : (
              <div ref={chartRef} style={{ zoom }} className="mx-auto w-max">
                <div className="org-chart flex flex-col items-center">
                  {/* the company box, unless the top unit already is the company */}
                  {!topIsCompany && <CompanyRoot name={chart.company.name} />}
                  <ul className={`oc-children ${topIsCompany ? 'oc-top' : ''}`}>
                    {chart.units.map((u) => (
                      <Branch
                        key={u.id}
                        node={u}
                        collapsed={collapsed}
                        toggle={toggle}
                        withMembers={withMembers}
                      />
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </DnDCtx.Provider>
        <DragOverlay dropAnimation={null}>
          {draggedUnit ? (
            <div className="flex items-center gap-2 rounded-xl border border-indigo-300 bg-white px-3 py-2 shadow-xl">
              <UnitTypeIcon type={draggedUnit.type} size={14} boxed />
              <span className="text-sm font-semibold">{draggedUnit.name}</span>
            </div>
          ) : draggedPerson ? (
            <div className="flex items-center gap-2 rounded-full border border-indigo-300 bg-white py-1 pl-1 pr-3 shadow-xl">
              <PersonAvatar
                name={draggedPerson.name}
                photo={draggedPerson.photo}
                size={24}
              />
              <span className="text-sm font-medium">{draggedPerson.name}</span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>
      <style dangerouslySetInnerHTML={{ __html: CHART_CSS }} />
    </div>
  );
}

/** Ring and label a drop target shows while something is dragged over it. */
function useDropLook(id: string) {
  const { t } = useI18n();
  const { dragging, overId, verdict } = useContext(DnDCtx);
  if (!dragging || overId !== id || dragging === id)
    return { ring: '', label: null as React.ReactNode };
  const v = verdict(dragging, id);
  if (v.ok) {
    return {
      ring: 'ring-2 ring-green-500 ring-offset-2',
      label: (
        <span className="rounded-full bg-green-600 px-2 py-0.5 text-[11px] font-semibold text-white">
          {t('org.chartDropHere')}
        </span>
      )
    };
  }
  if (!v.ok && v.same)
    return { ring: 'ring-2 ring-gray-300 ring-offset-2', label: null };
  return {
    ring: 'ring-2 ring-red-500 ring-offset-2',
    label: v.reason ? (
      <span className="block max-w-[200px] rounded-lg bg-red-600 px-2 py-1 text-center text-[11px] font-semibold leading-tight text-white">
        {v.reason}
      </span>
    ) : null
  };
}

const totals = new WeakMap<ChartNode, number>();
/** People in a unit and all its sub-units. */
export function totalPeople(n: ChartNode): number {
  const known = totals.get(n);
  if (known != null) return known;
  const sum =
    (n.memberCount || 0) + n.children.reduce((a, k) => a + totalPeople(k), 0);
  totals.set(n, sum);
  return sum;
}

function CompanyRoot({ name }: { name: string }) {
  const { dragging } = useContext(DnDCtx);
  const { setNodeRef } = useDroppable({ id: 'root' });
  const look = useDropLook('root');
  return (
    <div ref={setNodeRef} className="flex flex-col items-center gap-1">
      <div
        className={`flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-white shadow transition ${look.ring}`}
      >
        <Buildings2 size="20" color="#fff" variant="Bold" />
        <span className="font-semibold">{name}</span>
      </div>
      {dragging?.startsWith('unit:') && look.label}
    </div>
  );
}

function MemberRow({ m }: { m: Person }) {
  const { canMovePeople } = useContext(DnDCtx);
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `person:${m.id}`,
    disabled: !canMovePeople
  });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={`flex items-center gap-1.5 rounded px-1 py-0.5 ${
        canMovePeople
          ? 'cursor-grab hover:bg-gray-50 active:cursor-grabbing dark:hover:bg-gray-800'
          : ''
      } ${isDragging ? 'opacity-30' : ''}`}
    >
      <PersonAvatar name={m.name} photo={m.photo} size={18} />
      <span className="truncate text-[11px] text-gray-600 dark:text-gray-300">
        {m.name}
      </span>
    </div>
  );
}

function Branch({
  node,
  collapsed,
  toggle,
  withMembers
}: {
  node: ChartNode;
  collapsed: Set<number>;
  toggle: (id: number) => void;
  withMembers: boolean;
}) {
  const { t } = useI18n();
  const { canEdit } = useContext(DnDCtx);
  const id = `unit:${node.id}`;
  const drag = useDraggable({ id, disabled: !canEdit });
  const drop = useDroppable({ id });
  const look = useDropLook(id);
  const closed = collapsed.has(node.id);
  return (
    <li className="oc-node">
      <div
        ref={(el) => {
          drag.setNodeRef(el);
          drop.setNodeRef(el);
        }}
        {...drag.attributes}
        {...drag.listeners}
        className={`w-56 rounded-xl border border-gray-100 bg-white text-left shadow-sm transition dark:border-gray-700 dark:bg-gray-900 ${
          canEdit ? 'cursor-grab active:cursor-grabbing' : ''
        } ${drag.isDragging ? 'opacity-30' : ''} ${look.ring}`}
        style={{ borderTop: `4px solid ${UNIT_ACCENT[node.type]}` }}
      >
        <div className="px-3 pb-2 pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <UnitTypeBadge type={node.type} label={node.typeLabel} />
            <span className="text-[11px] text-gray-400">
              {/* everyone in the unit and its sub-units */}
              {t('org.ppl', { n: totalPeople(node) })}
            </span>
          </div>
          <p
            className="mt-1 truncate font-semibold text-gray-800 dark:text-white"
            title={node.name}
          >
            {node.name}
          </p>
          <div className="mt-2 flex items-center gap-2">
            {node.head ? (
              <>
                <PersonAvatar
                  name={node.head.name}
                  photo={node.head.photo}
                  size={28}
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-gray-700 dark:text-gray-200">
                    {node.head.name}
                  </p>
                  <p className="truncate text-xs text-gray-400">
                    {node.head.position || t('org.head')}
                  </p>
                </div>
              </>
            ) : (
              <p className="text-xs text-amber-600">{t('org.noHead')}</p>
            )}
          </div>
          {withMembers && node.members && node.members.length > 0 && (
            <div className="mt-2 border-t border-gray-50 pt-2 dark:border-gray-800">
              {node.members.slice(0, 6).map((m) => (
                <MemberRow key={m.id} m={m} />
              ))}
              {node.members.length > 6 && (
                <p className="text-xs text-gray-400">
                  {t('org.moreN', { n: node.members.length - 6 })}
                </p>
              )}
            </div>
          )}
          {look.label && (
            <div className="mt-2 flex justify-center">{look.label}</div>
          )}
        </div>
        {node.children.length > 0 && (
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => toggle(node.id)}
            className="w-full rounded-b-xl border-t border-gray-50 py-1 text-[11px] text-indigo-600 hover:bg-indigo-50/60 dark:border-gray-800"
          >
            {closed
              ? t('org.showSub', { n: node.children.length })
              : t('org.hideSub')}
          </button>
        )}
      </div>
      {!closed && node.children.length > 0 && (
        <ul className="oc-children">
          {node.children.map((c) => (
            <Branch
              key={c.id}
              node={c}
              collapsed={collapsed}
              toggle={toggle}
              withMembers={withMembers}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
