'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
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
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { EmptyState } from '@/components/ui/empty-state';
import { cn } from '@/lib/utils';

const TABS: OpsTab[] = [
  {
    key: 'schedules',
    icon: Clock,
    permission: 'attendance.policy'
  },
  {
    key: 'people',
    icon: UserTick,
    permission: 'attendance.policy'
  },
  {
    key: 'exceptions',
    icon: CalendarRemove,
    permission: 'attendance.policy'
  },
  {
    key: 'methods',
    icon: ScanBarcode,
    permission: 'attendance.policy'
  },
  {
    key: 'policy',
    icon: Book1,
    permission: 'attendance.policy'
  }
];

/**
 * Every permission that opens at least one attendance tab. Settings uses it to hide the whole
 * Attendance section when none of its tabs would open (E1); it does not change who can do what.
 */
export const ATTENDANCE_TAB_PERMISSIONS: string[] = Array.from(
  new Set(TABS.flatMap((tab) => [tab.permission].flat()))
);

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
        icon={<Clock size="24" variant="Bold" color="currentColor" />}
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
                  <Button size="sm" onClick={() => setEditingException('new')}>
                    <Add size={18} color="currentColor" />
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
                    <section
                      aria-labelledby="attops-locations-title"
                      className="space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3
                            id="attops-locations-title"
                            className="text-base font-semibold text-foreground sm:text-lg"
                          >
                            {t('attops.tab.locations')}
                          </h3>
                          <p className="text-sm text-muted-foreground">
                            {t('attops.hint.locations')}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setEditingLocation('new')}
                        >
                          <Add size={18} color="currentColor" />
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
                    variant="secondary"
                    onClick={() => setKindsOpen(true)}
                  >
                    <Category size={18} color="currentColor" />
                    {t('kinds.title')}
                  </Button>
                  <Button size="sm" onClick={() => setEditing('new')}>
                    <Add size={18} color="currentColor" />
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
                  className="w-full sm:w-52"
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
        <Banner tone="warning">
          {t('attops.withoutSchedule', { n: overview.withoutSchedule })}
        </Banner>
      )}
      {overview.schedules.length === 0 ? (
        <EmptyState
          icon={<Clock size={40} color="currentColor" variant="Linear" />}
          title={t('attops.empty')}
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {overview.schedules.map((s) => (
            <li
              key={s.id}
              className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xl font-bold tabular-nums text-foreground">
                    {s.startWorkTime} – {s.endWorkTime}
                  </p>
                  <p className="text-xs text-muted-foreground">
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
                    <Badge tone="success" className="mt-2">
                      {t('attops.flexChip', {
                        n: hoursBetween(s.startWorkTime, s.endWorkTime)
                      })}
                    </Badge>
                  )}
                </div>
                {s.isDefault && (
                  <Badge
                    tone="brand"
                    nowrap
                    icon={
                      <Star1 size={12} variant="Bold" color="currentColor" />
                    }
                  >
                    {t('attops.default')}
                  </Badge>
                )}
              </div>
              <button
                type="button"
                onClick={() => onShowPeople(s.id)}
                className="-mx-2 flex min-h-10 w-fit items-center gap-2 rounded-lg px-2 text-sm text-secondary-fg transition-colors duration-150 hover:bg-primary-soft hover:text-primary-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <People size={18} color="currentColor" />{' '}
                {s.people === 1
                  ? t('attops.peopleOne')
                  : t('attops.peopleCount', { n: s.people })}
              </button>
              {canEdit && (
                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  {!s.isDefault && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => makeDefault(s)}
                    >
                      <Star1 size={16} color="currentColor" />
                      {t('attops.makeDefault')}
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => onEdit(s)}>
                    <Edit2 size={16} color="currentColor" />
                    {t('cal.edit')}
                  </Button>
                  {/* the default schedule, or one people still work, cannot be deleted: don't offer it */}
                  {!s.isDefault && !s.people && (
                    <IconButton
                      variant="danger"
                      className="ml-auto"
                      label={`${t('org.remove')}: ${s.startWorkTime} – ${
                        s.endWorkTime
                      }`}
                      icon={<Trash size={18} color="currentColor" />}
                      onClick={() => remove(s)}
                    />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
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
  const toggle = (id: number, on: boolean) =>
    setPicked((s) => {
      const n = new Set(s);
      on ? n.add(id) : n.delete(id);
      return n;
    });

  /** The schedule picker of one person (in the table row and on the phone card). */
  const schedulePicker = (p: SchedulePerson) => (
    <Select
      size="sm"
      variant="bordered"
      aria-label={`${t('attops.schedule')}: ${p.name}`}
      placeholder={t('attops.noSchedule')}
      className="w-full min-w-[11rem] max-w-xs"
      isDisabled={saving}
      selectedKeys={
        p.scheduleId != null ? new Set([String(p.scheduleId)]) : new Set()
      }
      onSelectionChange={(k) => {
        const v = Array.from(k)[0];
        if (v && Number(v) !== p.scheduleId) apply(Number(v), [p.id]);
      }}
      classNames={{
        value:
          p.scheduleId == null
            ? 'text-warning-text group-data-[has-value=true]:text-warning-text'
            : ''
      }}
    >
      {schedules.map((s) => (
        <SelectItem key={String(s.id)}>{label(byId.get(s.id))}</SelectItem>
      ))}
    </Select>
  );

  const personCell = (p: SchedulePerson) => (
    <div className="flex min-w-0 items-center gap-3">
      <PersonAvatar name={p.name} photo={p.photo} size={32} />
      <div className="min-w-0">
        <p className="break-words font-medium text-foreground">{p.name}</p>
        <p className="break-words text-xs text-muted-foreground">
          {p.position || p.loginId}
        </p>
      </div>
    </div>
  );

  const columns: Column<SchedulePerson>[] = [
    { key: 'person', header: t('attops.person'), cell: personCell },
    {
      key: 'unit',
      header: t('ops.unit'),
      cell: (p) => (
        <span className="text-secondary-fg">{p.unitName || '—'}</span>
      )
    },
    {
      key: 'schedule',
      header: t('attops.schedule'),
      className: 'w-72',
      cell: schedulePicker
    }
  ];

  return (
    <div className="space-y-3">
      {picked.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-primary/30 bg-primary-soft px-3 py-2">
          <span
            className="text-sm font-medium text-primary-text"
            aria-live="polite"
          >
            {t('attops.selected', { n: picked.size })}
          </span>
          <Select
            size="sm"
            variant="bordered"
            aria-label={t('attops.moveTo')}
            placeholder={t('attops.moveTo')}
            className="w-full sm:w-56"
            selectedKeys={target ? new Set([target]) : new Set()}
            onSelectionChange={(k) => setTarget(String(Array.from(k)[0] ?? ''))}
          >
            {schedules.map((s) => (
              <SelectItem key={String(s.id)}>{label(s)}</SelectItem>
            ))}
          </Select>
          <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
            <Button
              size="sm"
              disabled={!target}
              loading={saving}
              onClick={() => apply(Number(target), Array.from(picked))}
            >
              {t('attops.apply')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setPicked(new Set())}
            >
              {t('common.cancel')}
            </Button>
          </div>
        </div>
      )}

      {shown.length === 0 ? (
        <EmptyState
          icon={<People size={40} color="currentColor" variant="Linear" />}
          title={t('attops.noPeople')}
        />
      ) : (
        <>
          {/* md and up: the shared table, with the schedule picker in its own column */}
          <div className="hidden md:block">
            <ResponsiveList
              rows={shown}
              columns={columns}
              rowKey={(p) => p.id}
              empty={t('attops.noPeople')}
              pageSize={Math.max(shown.length, 1)}
              selection={{
                selected: picked,
                onChange: (next) =>
                  setPicked(new Set(Array.from(next, Number))),
                label: (p) => p.name
              }}
            />
          </div>

          {/* phones: one card per person, the schedule picker inside the card */}
          <div className="space-y-2 md:hidden">
            <label className="flex min-h-10 items-center gap-3 px-1 text-sm text-secondary-fg">
              <input
                type="checkbox"
                className="h-5 w-5 cursor-pointer accent-primary"
                checked={allPicked}
                ref={(el) => {
                  if (el)
                    el.indeterminate =
                      !allPicked && shown.some((p) => picked.has(p.id));
                }}
                onChange={(e) =>
                  setPicked(
                    e.target.checked
                      ? new Set(shown.map((p) => p.id))
                      : new Set()
                  )
                }
              />
              {t('attops.selectAll')}
            </label>
            <ul className="space-y-2">
              {shown.map((p) => (
                <li
                  key={p.id}
                  className={cn(
                    'space-y-3 rounded-2xl border p-4',
                    picked.has(p.id)
                      ? 'border-primary/40 bg-primary-soft'
                      : 'border-border bg-background'
                  )}
                >
                  <div className="flex items-start gap-3">
                    <label className="-m-2.5 flex shrink-0 cursor-pointer p-2.5">
                      <input
                        type="checkbox"
                        className="h-5 w-5 cursor-pointer accent-primary"
                        checked={picked.has(p.id)}
                        onChange={(e) => toggle(p.id, e.target.checked)}
                        aria-label={p.name}
                      />
                    </label>
                    <div className="min-w-0 flex-1 text-sm">
                      {personCell(p)}
                      {p.unitName && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {t('ops.unit')}: {p.unitName}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="[&_[data-slot=base]]:max-w-none">
                    {schedulePicker(p)}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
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
    <Modal
      isOpen={!!value}
      onClose={onClose}
      size="md"
      placement="auto"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="text-lg font-semibold">
          {existing ? t('attops.editSchedule') : t('attops.newSchedule')}
        </ModalHeader>
        <ModalBody className="gap-4">
          <div className="grid grid-cols-2 gap-4">
            <Input
              type="time"
              variant="bordered"
              labelPlacement="outside"
              label={t('attops.start')}
              value={start}
              onValueChange={setStart}
            />
            <Input
              type="time"
              variant="bordered"
              labelPlacement="outside"
              label={t('attops.end')}
              value={end}
              onValueChange={setEnd}
            />
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">
            {t('attops.hours', { n: hoursBetween(start, end) })}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <Select
              variant="bordered"
              labelPlacement="outside"
              label={t('attops.kind')}
              className="min-w-[12rem] flex-1"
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
            <Button variant="secondary" onClick={() => setKindsOpen(true)}>
              <Add size={18} color="currentColor" />
              {t('kinds.add')}
            </Button>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={saving} onClick={save}>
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
