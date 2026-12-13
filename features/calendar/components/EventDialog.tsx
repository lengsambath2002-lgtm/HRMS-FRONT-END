'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Autocomplete,
  AutocompleteItem,
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Switch,
  Textarea
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import {
  Calendar1,
  CloseCircle,
  Edit2,
  Link1,
  Location,
  People,
  Trash,
  Video
} from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  CalendarEvent,
  deleteCalendarEvent,
  Directory,
  EVENT_COLORS,
  EventType,
  saveCalendarEvent
} from '@/features/calendar/api/calendar';
import { PersonAvatar, UnitTypeIcon } from '@/features/org/components/common';
import { UnitType } from '@/features/org/api/org';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const addDays = (s: string, n: number) => {
  const d = new Date(`${s}T00:00`);
  d.setDate(d.getDate() + n);
  return ymd(d);
};

type Form = {
  type: EventType;
  title: string;
  allDay: boolean;
  date: string;
  lastDay: string;
  startTime: string;
  endTime: string;
  location: string;
  meetingLink: string;
  description: string;
  everyone: boolean;
  attendeeIds: number[];
  unitIds: number[];
};

const blank = (day: string): Form => ({
  type: 'MEETING',
  title: '',
  allDay: false,
  date: day,
  lastDay: day,
  startTime: '09:00',
  endTime: '10:00',
  location: '',
  meetingLink: '',
  description: '',
  everyone: false,
  attendeeIds: [],
  unitIds: []
});

const fromEvent = (e: CalendarEvent): Form => {
  const s = new Date(e.start);
  const en = new Date(e.end);
  return {
    type: e.type,
    title: e.title,
    allDay: e.allDay,
    date: ymd(s),
    lastDay: e.allDay ? addDays(ymd(en), -1) : ymd(en),
    startTime: e.allDay ? '09:00' : hm(s),
    endTime: e.allDay ? '10:00' : hm(en),
    location: e.location || '',
    meetingLink: e.meetingLink || '',
    description: e.description || '',
    everyone: e.everyone,
    attendeeIds: e.attendees.map((a) => a.id),
    unitIds: e.units.map((u) => u.id)
  };
};

/**
 * View, create or change a calendar item. Meetings can be organised by anyone; company events and
 * holidays (and inviting the whole company) need the calendar permission.
 */
export default function EventDialog({
  open,
  event,
  day,
  directory,
  onClose,
  onSaved
}: {
  open: boolean;
  /** an existing event to show (and edit when allowed); null = new */
  event: CalendarEvent | null;
  /** first day for a new event (yyyy-MM-dd) */
  day: string;
  directory: Directory | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Form>(blank(day));
  const [saving, setSaving] = useState(false);
  // field errors shown under the fields (same pattern as the leave and overtime forms)
  const [errors, setErrors] = useState<{ title?: string; time?: string }>({});
  const canManage = !!directory?.canManage;

  useEffect(() => {
    if (!open) return;
    setEditing(!event);
    setForm(event ? fromEvent(event) : blank(day));
    setErrors({});
  }, [open, event, day]);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  const save = async () => {
    const next: { title?: string; time?: string } = {};
    if (!form.title.trim()) next.title = t('cal.needTitle');
    if (
      !form.allDay &&
      form.type !== 'HOLIDAY' &&
      form.endTime <= form.startTime
    )
      next.time = t('cal.endAfterStart');
    setErrors(next);
    if (next.title || next.time) return;
    const body: Record<string, any> = {
      type: form.type,
      title: form.title.trim(),
      allDay: form.allDay || form.type === 'HOLIDAY',
      start:
        form.allDay || form.type === 'HOLIDAY'
          ? form.date
          : `${form.date}T${form.startTime}`,
      end:
        form.allDay || form.type === 'HOLIDAY'
          ? form.lastDay || form.date
          : `${form.date}T${form.endTime}`,
      location: form.location,
      meetingLink: form.meetingLink,
      description: form.description,
      everyone: form.type === 'HOLIDAY' ? true : form.everyone,
      attendeeIds: form.attendeeIds,
      unitIds: form.unitIds
    };
    setSaving(true);
    try {
      await saveCalendarEvent(event?.id ?? null, body);
      toast.success(t('cal.saved'));
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (
      !event ||
      !(await confirmAction(t('cal.deleteConfirm', { title: event.title })))
    )
      return;
    try {
      await deleteCalendarEvent(event.id);
      toast.success(t('cal.deleted'));
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      size="xl"
      scrollBehavior="inside"
      // while a form is being filled in, Escape (e.g. to close a dropdown) or a stray click must not throw it away
      isKeyboardDismissDisabled={editing}
      isDismissable={!editing}
    >
      <ModalContent>
        {event && !editing ? (
          <Details
            event={event}
            onEdit={() => setEditing(true)}
            onDelete={remove}
            onClose={onClose}
          />
        ) : (
          <>
            <ModalHeader>
              {event ? t('cal.editTitle') : t('cal.newTitle')}
            </ModalHeader>
            <ModalBody className="gap-4">
              {/* what kind */}
              <div className="flex gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-800">
                {(['MEETING', 'EVENT', 'HOLIDAY'] as EventType[])
                  .filter((k) => k === 'MEETING' || canManage)
                  .map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        set({
                          type: k,
                          ...(k !== 'MEETING' ? { everyone: true } : {}),
                          ...(k === 'HOLIDAY' ? { allDay: true } : {})
                        })
                      }
                      className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition ${
                        form.type === k
                          ? 'bg-white shadow-sm dark:bg-gray-900'
                          : 'text-gray-500 hover:text-gray-800'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: EVENT_COLORS[k].dot }}
                      />
                      {t(`cal.type.${k}`)}
                    </button>
                  ))}
              </div>

              <Input
                autoFocus
                isRequired
                label={t('cal.title')}
                placeholder={t(`cal.titlePlaceholder.${form.type}`)}
                value={form.title}
                onValueChange={(v) => {
                  set({ title: v });
                  if (errors.title)
                    setErrors((e) => ({ ...e, title: undefined }));
                }}
                isInvalid={!!errors.title}
                errorMessage={errors.title}
              />

              {/* when */}
              <div className="rounded-xl border border-gray-100 p-3 dark:border-gray-800">
                <div className="mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Calendar1 size={16} color="#6B7280" /> {t('cal.when')}
                  </span>
                  {form.type !== 'HOLIDAY' && (
                    <Switch
                      color="success"
                      size="sm"
                      isSelected={form.allDay}
                      onValueChange={(v) => set({ allDay: v })}
                    >
                      <span className="text-xs">{t('cal.allDay')}</span>
                    </Switch>
                  )}
                </div>
                {form.allDay || form.type === 'HOLIDAY' ? (
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      type="date"
                      size="sm"
                      label={t('cal.firstDay')}
                      value={form.date}
                      onValueChange={(v) =>
                        set({
                          date: v,
                          lastDay: form.lastDay < v ? v : form.lastDay
                        })
                      }
                    />
                    <Input
                      type="date"
                      size="sm"
                      label={t('cal.lastDay')}
                      min={form.date}
                      value={form.lastDay}
                      onValueChange={(v) => set({ lastDay: v })}
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-3">
                    <Input
                      type="date"
                      size="sm"
                      label={t('cal.date')}
                      value={form.date}
                      onValueChange={(v) => set({ date: v })}
                    />
                    <Input
                      type="time"
                      size="sm"
                      label={t('cal.from')}
                      value={form.startTime}
                      onValueChange={(v) => set({ startTime: v })}
                    />
                    <Input
                      type="time"
                      size="sm"
                      label={t('cal.to')}
                      value={form.endTime}
                      onValueChange={(v) => {
                        set({ endTime: v });
                        if (errors.time)
                          setErrors((e) => ({ ...e, time: undefined }));
                      }}
                      isInvalid={!!errors.time}
                      errorMessage={errors.time}
                    />
                  </div>
                )}
              </div>

              {/* where */}
              {form.type !== 'HOLIDAY' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    size="sm"
                    label={t('cal.location')}
                    placeholder={t('org.optional')}
                    startContent={<Location size={14} color="#9CA3AF" />}
                    value={form.location}
                    onValueChange={(v) => set({ location: v })}
                  />
                  <Input
                    size="sm"
                    label={t('cal.link')}
                    placeholder="https://meet.google.com/…"
                    startContent={<Link1 size={14} color="#9CA3AF" />}
                    value={form.meetingLink}
                    onValueChange={(v) => set({ meetingLink: v })}
                  />
                </div>
              )}

              {/* who */}
              {form.type !== 'HOLIDAY' && (
                <div className="rounded-xl border border-gray-100 p-3 dark:border-gray-800">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="flex items-center gap-2 text-sm font-medium">
                      <People size={16} color="#6B7280" /> {t('cal.who')}
                    </span>
                    {canManage && (
                      <Switch
                        color="success"
                        size="sm"
                        isSelected={form.everyone}
                        onValueChange={(v) => set({ everyone: v })}
                      >
                        <span className="text-xs">{t('cal.everyone')}</span>
                      </Switch>
                    )}
                  </div>
                  {form.everyone ? (
                    <p className="text-xs text-gray-500">
                      {t('cal.everyoneHint')}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <ChipPicker
                        label={t('cal.addUnits')}
                        options={(directory?.units || []).map((u) => ({
                          id: u.id,
                          name: u.name,
                          type: u.type
                        }))}
                        value={form.unitIds}
                        onChange={(ids) => set({ unitIds: ids })}
                        render={(o) => (
                          <UnitTypeIcon
                            type={o.type as UnitType}
                            size={12}
                            boxed
                          />
                        )}
                      />
                      <ChipPicker
                        label={t('cal.addPeople')}
                        options={(directory?.people || []).map((p) => ({
                          id: p.id,
                          name: p.name,
                          photo: p.photo,
                          hint: p.unitName || p.position
                        }))}
                        value={form.attendeeIds}
                        onChange={(ids) => set({ attendeeIds: ids })}
                        render={(o) => (
                          <PersonAvatar
                            name={o.name}
                            photo={o.photo}
                            size={20}
                          />
                        )}
                      />
                      <p className="text-[11px] text-gray-400">
                        {t('cal.unitHint')}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <Textarea
                label={t('cal.notes')}
                placeholder={t('org.optional')}
                minRows={2}
                value={form.description}
                onValueChange={(v) => set({ description: v })}
              />
            </ModalBody>
            <ModalFooter>
              <Button
                variant="light"
                onPress={event ? () => setEditing(false) : onClose}
              >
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
          </>
        )}
      </ModalContent>
    </Modal>
  );
}

function Details({
  event,
  onEdit,
  onDelete,
  onClose
}: {
  event: CalendarEvent;
  onEdit: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const { t, lang } = useI18n() as any;
  const c = EVENT_COLORS[event.type];
  const s = new Date(event.start);
  const e = new Date(event.end);
  const locale = lang === 'km' ? 'km-KH' : 'en-GB';
  const dayFmt: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  };
  const when = event.allDay
    ? (() => {
        const last = new Date(e);
        last.setDate(last.getDate() - 1);
        return ymd(s) === ymd(last)
          ? formatDate(s, lang, dayFmt, locale)
          : `${formatDate(s, lang, dayFmt, locale)} – ${formatDate(
              last,
              lang,
              dayFmt,
              locale
            )}`;
      })()
    : `${formatDate(s, lang, dayFmt, locale)} · ${hm(s)}–${hm(e)}`;
  return (
    <>
      <ModalHeader className="flex flex-col gap-2">
        <span
          className="w-fit rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
          style={{ background: c.bg, color: c.fg }}
        >
          {t(`cal.type.${event.type}`)}
        </span>
        <span className="text-xl">{event.title}</span>
      </ModalHeader>
      <ModalBody className="gap-3 text-sm">
        <Row icon={<Calendar1 size={16} color="#6B7280" />}>{when}</Row>
        {event.location && (
          <Row icon={<Location size={16} color="#6B7280" />}>
            {event.location}
          </Row>
        )}
        {event.meetingLink && (
          <Row icon={<Video size={16} color="#6B7280" />}>
            <a
              href={event.meetingLink}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-indigo-600 hover:underline"
            >
              {t('cal.join')}
            </a>
          </Row>
        )}
        <Row icon={<People size={16} color="#6B7280" />}>
          {event.everyone ? (
            t('cal.everyone')
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {event.units.map((u) => (
                <span
                  key={`u${u.id}`}
                  className="inline-flex items-center gap-1 rounded-full bg-gray-100 py-0.5 pl-1 pr-2 text-xs dark:bg-gray-800"
                >
                  <UnitTypeIcon type={u.type as UnitType} size={11} boxed />{' '}
                  {u.name}
                </span>
              ))}
              {event.attendees.map((p) => (
                <span
                  key={`p${p.id}`}
                  className="inline-flex items-center gap-1 rounded-full bg-gray-100 py-0.5 pl-0.5 pr-2 text-xs dark:bg-gray-800"
                >
                  <PersonAvatar name={p.name} photo={p.photo} size={18} />{' '}
                  {p.name}
                </span>
              ))}
            </div>
          )}
        </Row>
        {event.description && (
          <p className="whitespace-pre-wrap rounded-xl bg-gray-50 p-3 text-gray-700 dark:bg-gray-800 dark:text-gray-200">
            {event.description}
          </p>
        )}
        <p className="text-xs text-gray-400">
          {t('cal.organisedBy', { name: event.organizer.name })}
        </p>
      </ModalBody>
      <ModalFooter>
        {event.canEdit && (
          <>
            <Button
              variant="light"
              color="danger"
              startContent={<Trash size={16} color="currentColor" />}
              onPress={onDelete}
              className="mr-auto"
            >
              {t('org.remove')}
            </Button>
            <Button
              variant="flat"
              startContent={<Edit2 size={16} color="currentColor" />}
              onPress={onEdit}
            >
              {t('cal.edit')}
            </Button>
          </>
        )}
        <Button color="primary" className="bg-indigo-600" onPress={onClose}>
          {t('common.close')}
        </Button>
      </ModalFooter>
    </>
  );
}

function Row({
  icon,
  children
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

type Option = {
  id: number;
  name: string;
  photo?: string | null;
  type?: string;
  hint?: string | null;
};

/** Search-and-add list shown as removable chips. */
function ChipPicker({
  label,
  options,
  value,
  onChange,
  render
}: {
  label: string;
  options: Option[];
  value: number[];
  onChange: (ids: number[]) => void;
  render: (o: Option) => React.ReactNode;
}) {
  const [key, setKey] = useState(0);
  const chosen = value
    .map((id) => options.find((o) => o.id === id))
    .filter(Boolean) as Option[];
  const left = useMemo(
    () => options.filter((o) => !value.includes(o.id)),
    [options, value]
  );
  return (
    <div>
      <Autocomplete
        key={key}
        size="sm"
        label={label}
        defaultItems={left}
        onSelectionChange={(k) => {
          if (!k) return;
          onChange([...value, Number(k)]);
          setKey((n) => n + 1); // clear the input
        }}
      >
        {(o) => (
          <AutocompleteItem
            key={o.id}
            textValue={o.name}
            startContent={render(o)}
          >
            <div className="min-w-0">
              <p className="truncate text-sm">{o.name}</p>
              {o.hint && (
                <p className="truncate text-[11px] text-gray-500">{o.hint}</p>
              )}
            </div>
          </AutocompleteItem>
        )}
      </Autocomplete>
      {chosen.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chosen.map((o) => (
            <span
              key={o.id}
              className="inline-flex items-center gap-1 rounded-full bg-indigo-50 py-0.5 pl-0.5 pr-1 text-xs text-indigo-800 dark:bg-indigo-500/15 dark:text-indigo-200"
            >
              {render(o)}
              <span className="px-1">{o.name}</span>
              <button
                type="button"
                aria-label={`Remove ${o.name}`}
                onClick={() => onChange(value.filter((id) => id !== o.id))}
              >
                <CloseCircle size={14} color="currentColor" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
