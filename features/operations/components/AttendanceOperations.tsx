'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Checkbox,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import {
  Book1,
  Add,
  CalendarRemove,
  Category,
  Clock,
  Edit2,
  People,
  ScanBarcode,
  Star1,
  Trash,
  UserTick
} from 'iconsax-react';
import RulePolicy from '@/features/policies/components/RulePolicy';
import {
  ExceptionDialog,
  ExceptionsTable
} from '@/features/attendance/components/ExceptionsPanel';
import {
  AttendanceException,
  listExceptions
} from '@/features/attendance/api/attendanceExceptions';
import {
  LocationDialog,
  LocationsGrid
} from '@/features/checkin/components/LocationsPanel';
import {
  MachineDialog,
  MethodsPanel
} from '@/features/checkin/components/MethodsPanel';
import {
  checkInSetup,
  CheckInSetup,
  Machine,
  WorkLocation
} from '@/features/checkin/api/checkin';
import OpsShell, { OpsTab } from '@/features/operations/components/OpsShell';
import {
  SearchBox,
  UnitFilter,
  useUnits
} from '@/features/operations/components/controls';
import { PersonAvatar } from '@/features/org/components/common';
import { errorMessage } from '@/features/employees/api/management';
import { saveBranding, announceBranding } from '@/hooks/useBranding';
import {
  assignSchedule,
  deleteSchedule,
  saveSchedule,
  Schedule,
  scheduleOverview,
  ScheduleOverview,
  SchedulePerson,
  schedulePeople,
  scheduleKinds,
  ScheduleKind
} from '@/features/schedule/api/schedules';
import ScheduleKindsDialog, {
  kindLabel
} from '@/features/schedule/components/ScheduleKindsDialog';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { ListSkeleton, StatCardsSkeleton } from '@/components/ui/skeletons';

const TABS: OpsTab[] = [
  {
    key: 'schedules',
    icon: Clock,
    permission: 'attendance.policy',
    color: '#0891B2'
  },
  {
    key: 'people',
    icon: UserTick,
    permission: 'attendance.policy',
    color: '#4F46E5'
  },
  {
    key: 'exceptions',
    icon: CalendarRemove,
    permission: 'attendance.policy',
    color: '#7C3AED'
  },
  {
    key: 'methods',
    icon: ScanBarcode,
    permission: 'attendance.policy',
    color: '#D97706'
  },
  {
    key: 'policy',
    icon: Book1,
    permission: 'attendance.policy',
    color: '#DB2777'
  }
];

const hoursBetween = (a: string, b: string) => {
  const [h1, m1] = a.split(':').map(Number);
  const [h2, m2] = b.split(':').map(Number);
  let mins = h2 * 60 + m2 - (h1 * 60 + m1);
  if (mins <= 0) mins += 24 * 60;
  return Math.round((mins / 60) * 10) / 10;
};

/** Work schedules and who works which one. */
/** The attendance operations; `embedded` shows them as a section of Settings. */
export function AttendanceOperations({
  embedded = false
}: {
  embedded?: boolean;
}) {
  const { t } = useI18n();
  const units = useUnits();
  const [overview, setOverview] = useState<ScheduleOverview | null>(null);
  const [people, setPeople] = useState<SchedulePerson[] | null>(null);
  const [editing, setEditing] = useState<Schedule | 'new' | null>(null);
  const [search, setSearch] = useState('');
  const [unitCode, setUnitCode] = useState('');
  const [scheduleFilter, setScheduleFilter] = useState('');
  const [kindsOpen, setKindsOpen] = useState(false);
  const [exceptions, setExceptions] = useState<AttendanceException[] | null>(
    null
  );
  const [editingException, setEditingException] = useState<
    AttendanceException | 'new' | null
  >(null);
  const loadExceptions = useCallback(() => {
    listExceptions()
      .then((r) => setExceptions(r.data.payload))
      .catch((e) => {
        setExceptions([]);
        toast.error(errorMessage(e));
      });
  }, []);
  useEffect(loadExceptions, [loadExceptions]);
  const [setup, setSetup] = useState<CheckInSetup | null>(null);
  const [editingLocation, setEditingLocation] = useState<
    WorkLocation | 'new' | null
  >(null);
  const [editingMachine, setEditingMachine] = useState<Machine | 'new' | null>(
    null
  );
  const loadSetup = useCallback(() => {
    checkInSetup()
      .then((r) => setSetup(r.data.payload))
      .catch((e) => toast.error(errorMessage(e)));
  }, []);
  useEffect(loadSetup, [loadSetup]);

  const load = useCallback(() => {
    scheduleOverview()
      .then((r) => setOverview(r.data.payload))
      .catch((e) => toast.error(errorMessage(e)));
    schedulePeople()
      .then((r) => setPeople(r.data.payload))
      .catch(() => setPeople([]));
  }, []);
  useEffect(load, [load]);

  const label = (s?: Schedule | null) =>
    s ? `${s.startWorkTime} – ${s.endWorkTime}` : t('attops.noSchedule');

  return (
    <>
      <OpsShell
        embedded={embedded}
        icon={<Clock size="24" variant="Bold" color="#596AF4" />}
        title={t('attops.title')}
        subtitle={t('attops.subtitle')}
        tabs={TABS}
        i18nPrefix="attops"
        render={(tab, access) => {
          if (tab === 'policy')
            return { content: <RulePolicy area="attendance" /> };
          const canEditSchedules =
            access.can('attendance.policy') || access.can('settings.manage');
          if (tab === 'exceptions') {
            return {
              toolbar: (
                <>
                  <SearchBox value={search} onChange={setSearch} />
                  <UnitFilter
                    units={units}
                    value={unitCode}
                    onChange={setUnitCode}
                  />
                  <Button
                    size="sm"
                    color="primary"
                    className="bg-indigo-600"
                    startContent={<Add size={16} color="currentColor" />}
                    onPress={() => setEditingException('new')}
                  >
                    {t('exc.add')}
                  </Button>
                </>
              ),
              content: (
                <ExceptionsTable
                  items={exceptions}
                  search={search}
                  unitCode={unitCode}
                  onEdit={setEditingException}
                  onChanged={loadExceptions}
                />
              )
            };
          }
          // methods, check-in locations and machines on one tab
          if (tab === 'methods') {
            return {
              content: (
                <MethodsPanel
                  setup={setup}
                  onChanged={loadSetup}
                  onAddMachine={() => setEditingMachine('new')}
                  onEditMachine={setEditingMachine}
                  locations={
                    <section>
                      <div className="mb-3 flex items-start justify-between gap-4">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {t('attops.tab.locations')}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-gray-400">
                            {t('attops.hint.locations')}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="flat"
                          color="primary"
                          startContent={<Add size={16} color="currentColor" />}
                          onPress={() => setEditingLocation('new')}
                        >
                          {t('ckin.addLocation')}
                        </Button>
                      </div>
                      <LocationsGrid
                        locations={setup?.locations ?? null}
                        qrOn={!!setup?.methods.includes('QR')}
                        onEdit={setEditingLocation}
                        onChanged={loadSetup}
                      />
                    </section>
                  }
                />
              )
            };
          }
          if (tab === 'schedules') {
            return {
              toolbar: canEditSchedules ? (
                <>
                  <Button
                    size="sm"
                    variant="flat"
                    startContent={<Category size={16} color="currentColor" />}
                    onPress={() => setKindsOpen(true)}
                  >
                    {t('kinds.title')}
                  </Button>
                  <Button
                    size="sm"
                    color="primary"
                    className="bg-indigo-600"
                    startContent={<Add size={16} color="currentColor" />}
                    onPress={() => setEditing('new')}
                  >
                    {t('attops.newSchedule')}
                  </Button>
                </>
              ) : undefined,
              content: (
                <SchedulesGrid
                  overview={overview}
                  canEdit={canEditSchedules}
                  onEdit={setEditing}
                  onChanged={load}
                  onShowPeople={(id) => {
                    setScheduleFilter(String(id));
                    access.go('people');
                  }}
                />
              )
            };
          }
          return {
            toolbar: (
              <>
                <SearchBox value={search} onChange={setSearch} />
                <UnitFilter
                  units={units}
                  value={unitCode}
                  onChange={setUnitCode}
                />
                <Select
                  size="sm"
                  variant="bordered"
                  aria-label={t('attops.schedule')}
                  placeholder={t('attops.allSchedules')}
                  className="w-52"
                  selectedKeys={
                    scheduleFilter ? new Set([scheduleFilter]) : new Set()
                  }
                  onSelectionChange={(k) =>
                    setScheduleFilter(String(Array.from(k)[0] ?? ''))
                  }
                  items={[
                    { key: '', text: t('attops.allSchedules') },
                    { key: 'none', text: t('attops.noSchedule') },
                    ...(overview?.schedules || []).map((s) => ({
                      key: String(s.id),
                      text: label(s)
                    }))
                  ]}
                >
                  {(o) => <SelectItem key={o.key}>{o.text}</SelectItem>}
                </Select>
              </>
            ),
            content: (
              <PeopleTable
                people={people}
                schedules={overview?.schedules || []}
                search={search}
                unitCode={unitCode}
                scheduleFilter={scheduleFilter}
                label={label}
                onChanged={load}
              />
            )
          };
        }}
      />
      <ScheduleDialog
        value={editing}
        onClose={() => setEditing(null)}
        onSaved={load}
      />
      <ScheduleKindsDialog
        isOpen={kindsOpen}
        onClose={() => setKindsOpen(false)}
        onChanged={load}
      />
      <ExceptionDialog
        value={editingException}
        people={people}
        onClose={() => setEditingException(null)}
        onSaved={loadExceptions}
      />
      <LocationDialog
        location={editingLocation}
        onClose={() => setEditingLocation(null)}
        onSaved={loadSetup}
      />
      <MachineDialog
        machine={editingMachine}
        setup={setup}
        onClose={() => setEditingMachine(null)}
        onSaved={loadSetup}
      />
    </>
  );
}

function SchedulesGrid({
  overview,
  canEdit,
  onEdit,
  onChanged,
  onShowPeople
}: {
  overview: ScheduleOverview | null;
  canEdit: boolean;
  onEdit: (s: Schedule) => void;
  onChanged: () => void;
  onShowPeople: (id: number) => void;
}) {
  const { t } = useI18n();
  if (!overview) return <StatCardsSkeleton count={3} />;

  const makeDefault = async (s: Schedule) => {
    try {
      const r = await saveBranding({ defaultHourSetId: s.id });
      announceBranding(r.data.payload);
      toast.success(t('attops.defaultSet'));
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const remove = async (s: Schedule) => {
    if (
      !(await confirmAction(
        t('attops.deleteConfirm', {
          time: `${s.startWorkTime} – ${s.endWorkTime}`
        })
      ))
    )
      return;
    try {
      await deleteSchedule(s.id);
      toast.success(t('attops.deleted'));
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="space-y-3">
      {overview.withoutSchedule > 0 && (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
          {t('attops.withoutSchedule', { n: overview.withoutSchedule })}
        </p>
      )}
      {overview.schedules.length === 0 ? (
        <p className="p-8 text-center text-sm text-gray-500">
          {t('attops.empty')}
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {overview.schedules.map((s) => (
            <div
              key={s.id}
              className="flex flex-col gap-3 rounded-2xl border border-gray-100 p-4 dark:border-gray-800"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xl font-semibold tabular-nums text-gray-900 dark:text-gray-100">
                    {s.startWorkTime} – {s.endWorkTime}
                  </p>
                  <p className="text-xs text-gray-500">
                    {t('attops.hours', {
                      n: hoursBetween(s.startWorkTime, s.endWorkTime)
                    })}
                    {s.workType
                      ? ` · ${
                          s.kindName?.trim() || t(`attops.type.${s.workType}`)
                        }`
                      : ''}
                  </p>
                  {s.workType === 'FLEXIBLE' && (
                    <p className="mt-1.5 inline-flex rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700">
                      {t('attops.flexChip', {
                        n: hoursBetween(s.startWorkTime, s.endWorkTime)
                      })}
                    </p>
                  )}
                </div>
                {s.isDefault && (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                    <Star1 size={12} variant="Bold" color="currentColor" />{' '}
                    {t('attops.default')}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => onShowPeople(s.id)}
                className="flex w-fit items-center gap-2 text-sm text-gray-600 hover:text-indigo-600 dark:text-gray-300"
              >
                <People size={16} color="currentColor" />{' '}
                {s.people === 1
                  ? t('attops.peopleOne')
                  : t('attops.peopleCount', { n: s.people })}
              </button>
              {canEdit && (
                <div className="mt-auto flex flex-wrap gap-1 border-t border-gray-100 pt-3 dark:border-gray-800">
                  {!s.isDefault && (
                    <Button
                      size="sm"
                      variant="light"
                      startContent={<Star1 size={14} color="currentColor" />}
                      onPress={() => makeDefault(s)}
                    >
                      {t('attops.makeDefault')}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="light"
                    startContent={<Edit2 size={14} color="currentColor" />}
                    onPress={() => onEdit(s)}
                  >
                    {t('cal.edit')}
                  </Button>
                  {/* the default schedule, or one people still work, cannot be deleted: don't offer it */}
                  {!s.isDefault && !s.people && (
                    <Button
                      size="sm"
                      variant="light"
                      color="danger"
                      className="ml-auto"
                      isIconOnly
                      aria-label={t('org.remove')}
                      onPress={() => remove(s)}
                    >
                      <Trash size={16} color="currentColor" />
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function PeopleTable({
  people,
  schedules,
  search,
  unitCode,
  scheduleFilter,
  label,
  onChanged
}: {
  people: SchedulePerson[] | null;
  schedules: Schedule[];
  search: string;
  unitCode: string;
  scheduleFilter: string;
  label: (s?: Schedule | null) => string;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [target, setTarget] = useState('');
  const [saving, setSaving] = useState(false);
  const byId = useMemo(
    () => new Map(schedules.map((s) => [s.id, s])),
    [schedules]
  );

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (people || []).filter(
      (p) =>
        (!q ||
          [p.name, p.loginId, p.position, p.unitName].some(
            (v) => v?.toLowerCase().includes(q)
          )) &&
        (!unitCode || p.unitCode === unitCode) &&
        (!scheduleFilter ||
          (scheduleFilter === 'none'
            ? p.scheduleId == null
            : String(p.scheduleId) === scheduleFilter))
    );
  }, [people, search, unitCode, scheduleFilter]);

  useEffect(() => setPicked(new Set()), [search, unitCode, scheduleFilter]);

  const apply = async (scheduleId: number, ids: number[]) => {
    setSaving(true);
    try {
      await assignSchedule(scheduleId, ids);
      toast.success(t('attops.moved', { n: ids.length }));
      setPicked(new Set());
      setTarget('');
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (!people) return <ListSkeleton rows={6} columns={4} />;
  const allPicked = shown.length > 0 && shown.every((p) => picked.has(p.id));

  return (
    <div>
      {picked.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl bg-indigo-50 px-3 py-2 dark:bg-indigo-500/10">
          <span className="text-sm font-medium text-indigo-800 dark:text-indigo-200">
            {t('attops.selected', { n: picked.size })}
          </span>
          <Select
            size="sm"
            aria-label={t('attops.moveTo')}
            placeholder={t('attops.moveTo')}
            className="w-56"
            selectedKeys={target ? new Set([target]) : new Set()}
            onSelectionChange={(k) => setTarget(String(Array.from(k)[0] ?? ''))}
          >
            {schedules.map((s) => (
              <SelectItem key={String(s.id)}>{label(s)}</SelectItem>
            ))}
          </Select>
          <Button
            size="sm"
            color="primary"
            className="bg-indigo-600"
            isDisabled={!target}
            isLoading={saving}
            onPress={() => apply(Number(target), Array.from(picked))}
          >
            {t('attops.apply')}
          </Button>
          <Button
            size="sm"
            variant="light"
            onPress={() => setPicked(new Set())}
          >
            {t('common.cancel')}
          </Button>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-left text-[11px] uppercase tracking-wide text-gray-500 dark:border-gray-800">
              <th className="w-10 px-2 py-2">
                <Checkbox
                  size="sm"
                  aria-label={t('attops.selectAll')}
                  isSelected={allPicked}
                  isIndeterminate={
                    !allPicked && shown.some((p) => picked.has(p.id))
                  }
                  onValueChange={(v) =>
                    setPicked(v ? new Set(shown.map((p) => p.id)) : new Set())
                  }
                />
              </th>
              <th className="px-2 py-2 font-semibold">{t('attops.person')}</th>
              <th className="px-2 py-2 font-semibold">{t('ops.unit')}</th>
              <th className="w-64 px-2 py-2 font-semibold">
                {t('attops.schedule')}
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.length === 0 && (
              <tr>
                <td colSpan={4} className="p-8 text-center text-gray-500">
                  {t('attops.noPeople')}
                </td>
              </tr>
            )}
            {shown.map((p) => (
              <tr
                key={p.id}
                className="border-b border-gray-50 hover:bg-gray-50/60 dark:border-gray-800 dark:hover:bg-gray-800/40"
              >
                <td className="px-2 py-2">
                  <Checkbox
                    size="sm"
                    aria-label={p.name}
                    isSelected={picked.has(p.id)}
                    onValueChange={(v) =>
                      setPicked((s) => {
                        const n = new Set(s);
                        v ? n.add(p.id) : n.delete(p.id);
                        return n;
                      })
                    }
                  />
                </td>
                <td className="px-2 py-2">
                  <div className="flex items-center gap-2">
                    <PersonAvatar name={p.name} photo={p.photo} size={30} />
                    <div className="min-w-0">
                      <p className="truncate font-medium">{p.name}</p>
                      <p className="truncate text-xs text-gray-500">
                        {p.position || p.loginId}
                      </p>
                    </div>
                  </div>
                </td>
                <td className="px-2 py-2 text-gray-600 dark:text-gray-300">
                  {p.unitName || '—'}
                </td>
                <td className="px-2 py-2">
                  <Select
                    size="sm"
                    variant="bordered"
                    aria-label={t('attops.schedule')}
                    placeholder={t('attops.noSchedule')}
                    selectedKeys={
                      p.scheduleId != null
                        ? new Set([String(p.scheduleId)])
                        : new Set()
                    }
                    onSelectionChange={(k) => {
                      const v = Array.from(k)[0];
                      if (v && Number(v) !== p.scheduleId)
                        apply(Number(v), [p.id]);
                    }}
                    classNames={{
                      value: p.scheduleId == null ? 'text-amber-600' : ''
                    }}
                  >
                    {schedules.map((s) => (
                      <SelectItem key={String(s.id)}>
                        {label(byId.get(s.id))}
                      </SelectItem>
                    ))}
                  </Select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ScheduleDialog({
  value,
  onClose,
  onSaved
}: {
  value: Schedule | 'new' | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('17:00');
  const [typeId, setTypeId] = useState('');
  const [types, setTypes] = useState<ScheduleKind[]>([]);
  const [kindsOpen, setKindsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const existing = value && value !== 'new' ? value : null;

  useEffect(() => {
    if (!value) return;
    setStart(existing?.startWorkTime || '08:00');
    setEnd(existing?.endWorkTime || '17:00');
    setTypeId(existing?.workHourSetId ? String(existing.workHourSetId) : '');
    scheduleKinds()
      .then((r) => {
        const list: ScheduleKind[] = r.data?.payload || [];
        setTypes(list);
        if (!existing && list[0]) setTypeId(String(list[0].id));
      })
      .catch(() => setTypes([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const save = async () => {
    setSaving(true);
    try {
      await saveSchedule(existing?.id ?? null, {
        startWorkTime: start,
        endWorkTime: end,
        workHourSetId: typeId ? Number(typeId) : null
      });
      toast.success(t('cal.saved'));
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={!!value} onClose={onClose} size="md">
      <ModalContent>
        <ModalHeader>
          {existing ? t('attops.editSchedule') : t('attops.newSchedule')}
        </ModalHeader>
        <ModalBody className="gap-4">
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="time"
              label={t('attops.start')}
              value={start}
              onValueChange={setStart}
            />
            <Input
              type="time"
              label={t('attops.end')}
              value={end}
              onValueChange={setEnd}
            />
          </div>
          <p className="-mt-2 text-xs text-gray-500">
            {t('attops.hours', { n: hoursBetween(start, end) })}
          </p>
          <div className="flex items-end gap-2">
            <Select
              label={t('attops.kind')}
              className="flex-1"
              selectedKeys={typeId ? new Set([typeId]) : new Set()}
              onSelectionChange={(k) =>
                setTypeId(String(Array.from(k)[0] ?? ''))
              }
              items={types}
            >
              {(w) => (
                <SelectItem
                  key={String(w.id)}
                  textValue={kindLabel(w, t)}
                  description={
                    w.name?.trim()
                      ? t('kinds.basedOn', {
                          basis: t(`attops.type.${w.basis}`)
                        })
                      : undefined
                  }
                >
                  {kindLabel(w, t)}
                </SelectItem>
              )}
            </Select>
            <Button
              variant="flat"
              className="h-14"
              startContent={<Add size={16} color="currentColor" />}
              onPress={() => setKindsOpen(true)}
            >
              {t('kinds.add')}
            </Button>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            color="primary"
            className="bg-indigo-600"
            isLoading={saving}
            onPress={save}
          >
            {t('common.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
      <ScheduleKindsDialog
        isOpen={kindsOpen}
        onClose={() => setKindsOpen(false)}
        onChanged={(list) => {
          setTypes(list);
          if (!typeId && list[0]) setTypeId(String(list[list.length - 1].id));
        }}
      />
    </Modal>
  );
}
