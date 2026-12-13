'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Checkbox,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Textarea
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Edit2, SearchNormal1, Trash } from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  addException,
  AttendanceException,
  deleteException,
  saveException
} from '@/features/attendance/api/attendanceExceptions';
import { SchedulePerson } from '@/features/schedule/api/schedules';
import { PersonAvatar } from '@/features/org/components/common';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { ListSkeleton, PanelSkeleton } from '@/components/ui/skeletons';

const today = () => new Date().toISOString().slice(0, 10);
const fmt = (d: string) =>
  new Date(d + 'T00:00:00').toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

/** Status of an exception relative to today: upcoming, now, or past. */
const when = (e: AttendanceException) => {
  const t = today();
  return e.endDate < t ? 'past' : e.startDate > t ? 'upcoming' : 'now';
};

export function ExceptionsTable({
  items,
  search,
  unitCode,
  onEdit,
  onChanged
}: {
  items: AttendanceException[] | null;
  search: string;
  unitCode: string;
  onEdit: (e: AttendanceException) => void;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (items || []).filter(
      (e) =>
        (!q ||
          [e.name, e.loginId, e.reason, e.unitName].some(
            (v) => v?.toLowerCase().includes(q)
          )) &&
        (!unitCode || e.unitCode === unitCode)
    );
  }, [items, search, unitCode]);

  if (!items) return <ListSkeleton rows={5} columns={5} />;

  const remove = async (e: AttendanceException) => {
    if (!(await confirmAction(t('exc.deleteConfirm', { name: e.name }))))
      return;
    try {
      await deleteException(e.id);
      toast.success(t('exc.deleted'));
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  const chip: Record<string, string> = {
    now: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    upcoming:
      'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
    past: 'bg-slate-100 dark:bg-gray-800 text-slate-500 dark:text-gray-400'
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-500 dark:text-gray-400">
        {t('exc.hint')}
      </p>
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-gray-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-gray-800/60 dark:text-gray-400">
            <tr>
              <th className="px-4 py-2.5 font-medium">{t('exc.person')}</th>
              <th className="px-4 py-2.5 font-medium">{t('exc.dates')}</th>
              <th className="px-4 py-2.5 font-medium">{t('exc.reason')}</th>
              <th className="px-4 py-2.5 font-medium">{t('exc.status')}</th>
              <th className="w-24 px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {!shown.length ? (
              <tr>
                <td colSpan={5} className="py-12 text-center text-slate-400">
                  {items.length ? t('exc.noMatch') : t('exc.empty')}
                </td>
              </tr>
            ) : (
              shown.map((e) => (
                <tr
                  key={e.id}
                  className="border-t border-slate-100 dark:border-gray-800"
                >
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <PersonAvatar name={e.name} photo={e.photo} size={30} />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900 dark:text-white">
                          {e.name}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-gray-400">
                          {e.unitName || e.position || e.loginId}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-slate-700 dark:text-gray-200">
                    {e.startDate === e.endDate
                      ? fmt(e.startDate)
                      : `${fmt(e.startDate)} – ${fmt(e.endDate)}`}
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      {e.days === 1
                        ? t('exc.dayOne')
                        : t('exc.days', { n: e.days })}
                    </p>
                  </td>
                  <td className="max-w-xs px-4 py-2.5 text-slate-700 dark:text-gray-200">
                    <p className="line-clamp-2">{e.reason}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        chip[when(e)]
                      }`}
                    >
                      {t(`exc.when.${when(e)}`)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    <div className="flex justify-end gap-1">
                      <Button
                        size="sm"
                        variant="light"
                        isIconOnly
                        aria-label={t('exc.edit')}
                        onPress={() => onEdit(e)}
                      >
                        <Edit2 size={16} color="currentColor" />
                      </Button>
                      <Button
                        size="sm"
                        variant="light"
                        color="danger"
                        isIconOnly
                        aria-label={t('exc.delete')}
                        onPress={() => remove(e)}
                      >
                        <Trash size={16} color="currentColor" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Add an exception for one or more people, or edit one person's. */
export function ExceptionDialog({
  value,
  people,
  onClose,
  onSaved
}: {
  value: AttendanceException | 'new' | null;
  people: SchedulePerson[] | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const editing = value && value !== 'new' ? value : null;
  const [start, setStart] = useState(today());
  const [end, setEnd] = useState(today());
  const [reason, setReason] = useState('');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [q, setQ] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!value) return;
    setStart(editing?.startDate || today());
    setEnd(editing?.endDate || today());
    setReason(editing?.reason || '');
    setPicked(new Set());
    setQ('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (people || []).filter(
      (p) =>
        !s ||
        [p.name, p.loginId, p.unitName, p.position].some(
          (v) => v?.toLowerCase().includes(s)
        )
    );
  }, [people, q]);
  const allPicked = list.length > 0 && list.every((p) => picked.has(p.id));
  const valid =
    start &&
    end &&
    end >= start &&
    reason.trim() &&
    (editing || picked.size > 0);

  const save = async () => {
    setSaving(true);
    try {
      if (editing) {
        await saveException(editing.id, {
          startDate: start,
          endDate: end,
          reason: reason.trim()
        });
        toast.success(t('exc.saved'));
      } else {
        await addException({
          userIds: Array.from(picked),
          startDate: start,
          endDate: end,
          reason: reason.trim()
        });
        toast.success(
          picked.size === 1
            ? t('exc.addedOne')
            : t('exc.added', { n: picked.size })
        );
      }
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e), { duration: 6000 });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={!!value}
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col">
          {editing ? t('exc.editTitle') : t('exc.add')}
          {editing && (
            <span className="text-sm font-normal text-slate-500 dark:text-gray-400">
              {editing.name}
            </span>
          )}
        </ModalHeader>
        <ModalBody className="gap-3">
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="date"
              label={t('exc.from')}
              value={start}
              onValueChange={(v) => {
                setStart(v);
                if (v > end) setEnd(v);
              }}
              variant="bordered"
            />
            <Input
              type="date"
              label={t('exc.to')}
              value={end}
              min={start}
              onValueChange={setEnd}
              variant="bordered"
            />
          </div>
          <Textarea
            label={t('exc.reason')}
            placeholder={t('exc.reasonPlaceholder')}
            value={reason}
            onValueChange={setReason}
            variant="bordered"
            minRows={2}
            maxLength={255}
          />
          {!editing && (
            <div className="rounded-xl border border-slate-200 dark:border-gray-800">
              <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2 dark:border-gray-800">
                <Checkbox
                  size="sm"
                  isSelected={allPicked}
                  onValueChange={(v) =>
                    setPicked((s) => {
                      const n = new Set(s);
                      list.forEach((p) => (v ? n.add(p.id) : n.delete(p.id)));
                      return n;
                    })
                  }
                >
                  <span className="text-sm font-medium">
                    {t('exc.people', { n: picked.size })}
                  </span>
                </Checkbox>
                <Input
                  size="sm"
                  className="ml-auto w-48"
                  placeholder={t('exc.findPerson')}
                  value={q}
                  onValueChange={setQ}
                  startContent={
                    <SearchNormal1 size={14} color="currentColor" />
                  }
                />
              </div>
              <div className="max-h-56 overflow-y-auto py-1">
                {!people ? (
                  <PanelSkeleton rows={3} bare className="px-3 py-2" />
                ) : (
                  list.map((p) => (
                    <label
                      key={p.id}
                      className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 hover:bg-slate-50"
                    >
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
                      <PersonAvatar name={p.name} photo={p.photo} size={26} />
                      <span className="truncate text-sm text-slate-800 dark:text-gray-100">
                        {p.name}
                      </span>
                      <span className="ml-auto truncate text-xs text-slate-500 dark:text-gray-400">
                        {p.unitName}
                      </span>
                    </label>
                  ))
                )}
              </div>
            </div>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('exc.cancel')}
          </Button>
          <Button
            color="primary"
            className="bg-indigo-600"
            isLoading={saving}
            isDisabled={!valid}
            onPress={save}
          >
            {t('exc.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
