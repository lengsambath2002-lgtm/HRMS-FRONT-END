'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Switch,
  Textarea
} from '@nextui-org/react';
import {
  closestCenter,
  DndContext,
  DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  useSortable,
  verticalListSortingStrategy
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import toast from 'react-hot-toast';
import { Add, Edit2, HambergerMenu, Trash } from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  CareerGrade,
  data,
  deleteCareerGrade,
  deleteJobLevel,
  deletePosition,
  JobLevel,
  listCareerGrades,
  listJobLevels,
  listPositions,
  orderJobLevels,
  OrgTree,
  orgTree,
  OrgUnit,
  Position,
  saveCareerGrade,
  saveJobLevel,
  savePosition
} from '@/features/org/api/org';
import { EmptyState, UnitPicker } from '@/features/org/components/common';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { PanelSkeleton } from '@/components/ui/skeletons';

type Editing =
  | { kind: 'level'; item: JobLevel | null }
  | { kind: 'grade'; item: CareerGrade | null; track?: CareerGrade['track'] }
  | { kind: 'position'; item: Position | null }
  | null;

/** Job levels, career grades and positions. */
export default function JobCatalog({ canEdit }: { canEdit: boolean }) {
  const { t } = useI18n();
  const [levels, setLevels] = useState<JobLevel[] | null>(null);
  const [grades, setGrades] = useState<CareerGrade[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [units, setUnits] = useState<OrgUnit[]>([]);
  const [editing, setEditing] = useState<Editing>(null);
  const [unitFilter, setUnitFilter] = useState<number | null>(null);

  const load = async () => {
    try {
      const [l, g, p, tr] = await Promise.all([
        listJobLevels(),
        listCareerGrades(),
        listPositions(),
        orgTree()
      ]);
      setLevels(data<JobLevel[]>(l) || []);
      setGrades(data<CareerGrade[]>(g) || []);
      setPositions(data<Position[]>(p) || []);
      setUnits(data<OrgTree>(tr)?.units || []);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not load jobs.'));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );
  const onLevelDrag = async (e: DragEndEvent) => {
    if (!levels || !e.over || e.active.id === e.over.id) return;
    const from = levels.findIndex((l) => l.id === e.active.id);
    const to = levels.findIndex((l) => l.id === e.over!.id);
    const next = arrayMove(levels, from, to);
    setLevels(next);
    try {
      setLevels(data<JobLevel[]>(await orderJobLevels(next.map((l) => l.id))));
    } catch (err) {
      toast.error(errorMessage(err));
      load();
    }
  };

  const remove = async (fn: () => Promise<any>, what: string) => {
    if (!(await confirmAction(t('org.deleteConfirm', { name: what })))) return;
    try {
      await fn();
      toast.success('Deleted');
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const shownPositions = positions.filter(
    (p) => !unitFilter || p.unitId === unitFilter
  );
  const totals = shownPositions.reduce(
    (a, p) => ({
      headcount: a.headcount + p.headcount,
      filled: a.filled + p.filled,
      open: a.open + p.vacancies
    }),
    { headcount: 0, filled: 0, open: 0 }
  );

  if (!levels) {
    return (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <PanelSkeleton rows={5} />
        <PanelSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* levels */}
      <Card
        title={t('org.jobLevels')}
        subtitle={canEdit ? t('org.jobLevelsHint') : t('org.jobLevelsView')}
        action={
          canEdit && (
            <AddButton
              onPress={() => setEditing({ kind: 'level', item: null })}
            />
          )
        }
      >
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onLevelDrag}
        >
          <SortableContext
            items={levels.map((l) => l.id)}
            strategy={verticalListSortingStrategy}
          >
            {levels.map((l, i) => (
              <LevelRow
                key={l.id}
                level={l}
                index={i}
                canEdit={canEdit}
                onEdit={() => setEditing({ kind: 'level', item: l })}
                onDelete={() => remove(() => deleteJobLevel(l.id), l.name)}
              />
            ))}
          </SortableContext>
        </DndContext>
      </Card>

      {/* grades */}
      <Card title={t('org.careerGrades')} subtitle={t('org.careerGradesHint')}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(['MANAGEMENT', 'INDIVIDUAL'] as const).map((track) => (
            <div key={track}>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {track === 'MANAGEMENT'
                    ? t('org.mgmtTrack')
                    : t('org.icTrack')}
                </p>
                {canEdit && (
                  <Button
                    isIconOnly
                    size="sm"
                    variant="light"
                    aria-label="Add grade"
                    onPress={() =>
                      setEditing({ kind: 'grade', item: null, track })
                    }
                  >
                    <Add size="16" color="#596AF4" />
                  </Button>
                )}
              </div>
              <div className="space-y-1.5">
                {grades
                  .filter((g) => g.track === track)
                  .map((g) => (
                    <div
                      key={g.id}
                      className={`group flex items-center gap-2 rounded-lg border border-gray-100 px-3 py-2 dark:border-gray-800 ${
                        g.active ? '' : 'opacity-50'
                      }`}
                    >
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[11px] font-bold ${
                          track === 'MANAGEMENT'
                            ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300'
                            : 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300'
                        }`}
                      >
                        {g.code}
                      </span>
                      <span className="min-w-0 flex-1 break-words text-sm">
                        {g.name}
                      </span>
                      {canEdit && (
                        <span className="flex shrink-0 transition lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
                          <IconBtn
                            onPress={() =>
                              setEditing({ kind: 'grade', item: g })
                            }
                            icon={<Edit2 size="14" color="#596AF4" />}
                            label="Edit"
                          />
                          <IconBtn
                            onPress={() =>
                              remove(() => deleteCareerGrade(g.id), g.name)
                            }
                            icon={<Trash size="14" color="#DC2626" />}
                            label="Delete"
                          />
                        </span>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* positions */}
      <div className="xl:col-span-2">
        <Card
          title={t('org.positions')}
          subtitle={t('org.seatsFilled', {
            f: totals.filled,
            h: totals.headcount,
            o: totals.open
          })}
          action={
            <div className="flex items-center gap-2">
              <div className="w-64">
                <UnitPicker
                  units={units}
                  value={unitFilter}
                  onChange={setUnitFilter}
                  label={t('org.unit')}
                  allowNone
                  noneLabel={t('org.allUnits')}
                />
              </div>
              {canEdit && (
                <AddButton
                  onPress={() => setEditing({ kind: 'position', item: null })}
                />
              )}
            </div>
          }
        >
          {shownPositions.length === 0 ? (
            <EmptyState
              title={t('org.noPositions')}
              hint={t('org.noPositionsHint')}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-xs text-gray-500 dark:border-gray-800">
                    <th className="py-2 pr-3 font-medium">
                      {t('org.colPosition')}
                    </th>
                    <th className="py-2 pr-3 font-medium">{t('org.unit')}</th>
                    <th className="py-2 pr-3 font-medium">
                      {t('org.colLevel')}
                    </th>
                    <th className="py-2 pr-3 font-medium">
                      {t('org.colGrade')}
                    </th>
                    <th className="py-2 pr-3 font-medium">
                      {t('org.colReportsTo')}
                    </th>
                    <th className="py-2 pr-3 font-medium">
                      {t('org.colSeats')}
                    </th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {shownPositions.map((p) => (
                    <tr
                      key={p.id}
                      className={`group border-b border-gray-50 dark:border-gray-800 ${
                        p.active ? '' : 'opacity-50'
                      }`}
                    >
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-gray-800 dark:text-gray-100">
                          {p.title}
                        </p>
                        <p className="text-[11px] text-gray-400">{p.code}</p>
                      </td>
                      <td
                        className="py-2.5 pr-3 text-gray-600 dark:text-gray-300"
                        title={p.unitPath || ''}
                      >
                        {p.unitName || (
                          <span className="text-gray-400">{t('org.any')}</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-gray-600 dark:text-gray-300">
                        {p.jobLevelName || '—'}
                      </td>
                      <td className="py-2.5 pr-3 text-gray-600 dark:text-gray-300">
                        {p.careerGradeName || '—'}
                      </td>
                      <td className="py-2.5 pr-3 text-gray-600 dark:text-gray-300">
                        {p.reportsToTitle || '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <SeatBar filled={p.filled} total={p.headcount} />
                      </td>
                      <td className="py-2.5 text-right">
                        {canEdit && (
                          <span className="inline-flex shrink-0 transition lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
                            <IconBtn
                              onPress={() =>
                                setEditing({ kind: 'position', item: p })
                              }
                              icon={<Edit2 size="14" color="#596AF4" />}
                              label="Edit"
                            />
                            <IconBtn
                              onPress={() =>
                                remove(() => deletePosition(p.id), p.title)
                              }
                              icon={<Trash size="14" color="#DC2626" />}
                              label="Delete"
                            />
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <EditDialog
        editing={editing}
        onClose={() => setEditing(null)}
        levels={levels}
        grades={grades}
        positions={positions}
        units={units}
        onSaved={load}
      />
    </div>
  );
}

function LevelRow({
  level,
  index,
  canEdit,
  onEdit,
  onDelete
}: {
  level: JobLevel;
  index: number;
  canEdit: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useI18n();
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: level.id, disabled: !canEdit });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`group mb-1.5 flex items-center gap-3 rounded-lg border border-gray-100 bg-white px-3 py-2 dark:border-gray-800 dark:bg-gray-900 ${
        isDragging ? 'z-10 shadow-lg' : ''
      } ${level.active ? '' : 'opacity-50'}`}
    >
      {canEdit && (
        <span
          {...attributes}
          {...listeners}
          className="cursor-grab text-gray-300 active:cursor-grabbing"
          aria-label="Drag to reorder"
        >
          <HambergerMenu size="16" color="#9CA3AF" />
        </span>
      )}
      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gray-100 text-[11px] font-bold text-gray-600 dark:bg-gray-800">
        {index + 1}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-medium">
          {level.name}
        </span>
        {level.managerial && (
          <span className="mt-0.5 inline-block rounded-md bg-violet-50 px-1.5 py-0.5 text-[11px] text-violet-700 dark:bg-violet-500/15 dark:text-violet-300 sm:hidden">
            {t('org.manager')}
          </span>
        )}
      </span>
      {level.managerial && (
        <span className="hidden shrink-0 rounded-md bg-violet-50 px-1.5 py-0.5 text-[11px] text-violet-700 dark:bg-violet-500/15 dark:text-violet-300 sm:inline">
          {t('org.manager')}
        </span>
      )}
      {canEdit && (
        <span className="flex shrink-0 transition lg:opacity-0 lg:group-focus-within:opacity-100 lg:group-hover:opacity-100">
          <IconBtn
            onPress={onEdit}
            icon={<Edit2 size="14" color="#596AF4" />}
            label="Edit"
          />
          <IconBtn
            onPress={onDelete}
            icon={<Trash size="14" color="#DC2626" />}
            label="Delete"
          />
        </span>
      )}
    </div>
  );
}

function SeatBar({ filled, total }: { filled: number; total: number }) {
  const pct = total ? Math.min(100, (filled / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-100">
        <div
          className={`h-full ${
            filled >= total ? 'bg-green-500' : 'bg-amber-400'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span
        className={`text-xs ${
          filled < total ? 'text-amber-600' : 'text-gray-500'
        }`}
      >
        {filled}/{total}
      </span>
    </div>
  );
}

function Card({
  title,
  subtitle,
  action,
  children
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm dark:border-gray-800 dark:bg-gray-900">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-gray-800 dark:text-white">
            {title}
          </h3>
          {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const AddButton = ({ onPress }: { onPress: () => void }) => {
  const { t } = useI18n();
  return (
    <Button
      size="sm"
      color="primary"
      startContent={<Add size="16" color="currentColor" />}
      onPress={onPress}
    >
      {t('org.add')}
    </Button>
  );
};

const IconBtn = ({
  onPress,
  icon,
  label
}: {
  onPress: () => void;
  icon: React.ReactNode;
  label: string;
}) => (
  <Button
    isIconOnly
    size="sm"
    variant="light"
    aria-label={label}
    onPress={onPress}
    className="h-7 w-7 min-w-0"
  >
    {icon}
  </Button>
);

function EditDialog({
  editing,
  onClose,
  levels,
  grades,
  positions,
  units,
  onSaved
}: {
  editing: Editing;
  onClose: () => void;
  levels: JobLevel[];
  grades: CareerGrade[];
  positions: Position[];
  units: OrgUnit[];
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    if (editing.kind === 'level') {
      setForm({
        name: editing.item?.name || '',
        code: editing.item?.code || '',
        managerial: editing.item?.managerial ?? false,
        active: editing.item?.active ?? true
      });
    } else if (editing.kind === 'grade') {
      setForm({
        name: editing.item?.name || '',
        code: editing.item?.code || '',
        track: editing.item?.track || editing.track || 'INDIVIDUAL',
        active: editing.item?.active ?? true
      });
    } else {
      const p = editing.item;
      setForm({
        title: p?.title || '',
        code: p?.code || '',
        unitId: p?.unitId ?? null,
        jobLevelId: p?.jobLevelId ?? null,
        careerGradeId: p?.careerGradeId ?? null,
        reportsToPositionId: p?.reportsToPositionId ?? null,
        headcount: String(p?.headcount ?? 1),
        description: p?.description || '',
        active: p?.active ?? true
      });
    }
  }, [editing]);

  const otherPositions = useMemo(
    () =>
      positions.filter(
        (p) => p.id !== (editing?.kind === 'position' ? editing.item?.id : -1)
      ),
    [positions, editing]
  );

  if (!editing) return null;
  const set = (k: string, v: any) => setForm((f) => ({ ...f, [k]: v }));
  const kindKey = { level: 'Level', grade: 'Grade', position: 'Position' }[
    editing.kind
  ];

  const save = async () => {
    setSaving(true);
    try {
      const body = { ...form };
      if (!body.code) delete body.code;
      if (editing.kind === 'level')
        await saveJobLevel(editing.item?.id ?? null, body);
      else if (editing.kind === 'grade')
        await saveCareerGrade(editing.item?.id ?? null, body);
      else
        await savePosition(editing.item?.id ?? null, {
          ...body,
          headcount: Number(body.headcount || 0)
        });
      toast.success('Saved');
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save.'));
    } finally {
      setSaving(false);
    }
  };

  const nameKey = editing.kind === 'position' ? 'title' : 'name';
  return (
    <Modal
      isOpen
      onOpenChange={(o) => !o && onClose()}
      size={editing.kind === 'position' ? '2xl' : 'md'}
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader>
          {t(editing.item ? `org.edit${kindKey}` : `org.new${kindKey}`)}
        </ModalHeader>
        <ModalBody>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              isRequired
              autoFocus
              label={
                editing.kind === 'position'
                  ? t('org.titleLabel')
                  : t('org.name')
              }
              value={form[nameKey] || ''}
              onValueChange={(v) => set(nameKey, v)}
            />
            <Input
              label={t('org.code')}
              placeholder={t('org.codeAutomatic')}
              value={form.code || ''}
              onValueChange={(v) => set('code', v.toUpperCase())}
            />
          </div>
          {editing.kind === 'level' && (
            <Switch
              color="success"
              size="sm"
              isSelected={!!form.managerial}
              onValueChange={(v) => set('managerial', v)}
            >
              <span className="text-sm">{t('org.managesPeople')}</span>
            </Switch>
          )}
          {editing.kind === 'grade' && (
            <Select
              label={t('org.track')}
              selectedKeys={[form.track]}
              onChange={(e) => e.target.value && set('track', e.target.value)}
            >
              <SelectItem key="MANAGEMENT">{t('org.management')}</SelectItem>
              <SelectItem key="INDIVIDUAL">{t('org.individual')}</SelectItem>
            </Select>
          )}
          {editing.kind === 'position' && (
            <>
              <UnitPicker
                units={units}
                value={form.unitId}
                onChange={(v) => set('unitId', v)}
                allowNone
                noneLabel={t('org.anyUnit')}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Select
                  label={t('org.jobLevel')}
                  selectedKeys={
                    form.jobLevelId ? [String(form.jobLevelId)] : []
                  }
                  onChange={(e) =>
                    set(
                      'jobLevelId',
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                >
                  {levels.map((l) => (
                    <SelectItem key={String(l.id)}>{l.name}</SelectItem>
                  ))}
                </Select>
                <Select
                  label={t('org.careerGrade')}
                  selectedKeys={
                    form.careerGradeId ? [String(form.careerGradeId)] : []
                  }
                  onChange={(e) =>
                    set(
                      'careerGradeId',
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                >
                  {grades.map((g) => (
                    <SelectItem
                      key={String(g.id)}
                      textValue={`${g.code} ${g.name}`}
                    >
                      {g.code} · {g.name}
                    </SelectItem>
                  ))}
                </Select>
                <Select
                  label={t('org.reportsToPosition')}
                  selectedKeys={
                    form.reportsToPositionId
                      ? [String(form.reportsToPositionId)]
                      : []
                  }
                  onChange={(e) =>
                    set(
                      'reportsToPositionId',
                      e.target.value ? Number(e.target.value) : null
                    )
                  }
                >
                  {otherPositions.map((p) => (
                    <SelectItem key={String(p.id)} textValue={p.title}>
                      {p.title}{' '}
                      <span className="text-[11px] text-gray-400">
                        {p.unitName}
                      </span>
                    </SelectItem>
                  ))}
                </Select>
                <Input
                  type="number"
                  min={0}
                  label={t('org.seatsHeadcount')}
                  value={form.headcount}
                  onValueChange={(v) => set('headcount', v)}
                />
              </div>
              <Textarea
                label={t('org.description')}
                minRows={2}
                value={form.description}
                onValueChange={(v) => set('description', v)}
              />
            </>
          )}
          {editing.item && (
            <Switch
              color="success"
              size="sm"
              isSelected={!!form.active}
              onValueChange={(v) => set('active', v)}
            >
              <span className="text-sm">{t('org.active')}</span>
            </Switch>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('org.cancel')}
          </Button>
          <Button
            color="primary"
            isLoading={saving}
            isDisabled={!String(form[nameKey] || '').trim()}
            onPress={save}
          >
            {t('org.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
