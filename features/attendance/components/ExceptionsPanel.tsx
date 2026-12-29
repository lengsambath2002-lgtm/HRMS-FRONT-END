'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useMemo, useState } from 'react';
import {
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
import { CalendarRemove, SearchNormal1 } from 'iconsax-react';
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
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Tone } from '@/lib/ui/status';
import { isoDay } from '@/lib/listFormat';
import { appNow } from '@/features/attendance/dayStatus';

// the company's date (UTC+7); toISOString() gave yesterday until 07:00 in Cambodia
const today = () => isoDay(appNow());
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
  const tone: Record<string, Tone> = {
    now: 'success',
    upcoming: 'info',
    past: 'neutral'
  };
  const dates = (e: AttendanceException) =>
    e.startDate === e.endDate
      ? fmt(e.startDate)
      : `${fmt(e.startDate)} – ${fmt(e.endDate)}`;
  const columns: Column<AttendanceException>[] = [
    {
      key: 'person',
      header: t('exc.person'),
      phone: 'title',
      cell: (e) => (
        <div className="flex min-w-0 items-center gap-3">
          <PersonAvatar name={e.name} photo={e.photo} size={32} />
          <div className="min-w-0">
            <p className="break-words font-medium text-foreground">{e.name}</p>
            <p className="break-words text-xs font-normal text-muted-foreground">
              {e.unitName || e.position || e.loginId}
            </p>
          </div>
        </div>
      )
    },
    {
      key: 'dates',
      header: t('exc.dates'),
      cell: (e) => (
        <div className="tabular-nums text-secondary-fg">
          <span className="md:whitespace-nowrap">{dates(e)}</span>
          <p className="text-xs text-muted-foreground">
            {e.days === 1 ? t('exc.dayOne') : t('exc.days', { n: e.days })}
          </p>
        </div>
      )
    },
    {
      key: 'reason',
      header: t('exc.reason'),
      className: 'max-w-xs',
      cell: (e) => (
        <p className="line-clamp-2 break-words text-secondary-fg">{e.reason}</p>
      )
    },
    {
      key: 'status',
      header: t('exc.status'),
      phone: 'aside',
      cell: (e) => (
        <Badge tone={tone[when(e)]} nowrap>
          {t(`exc.when.${when(e)}`)}
        </Badge>
      )
    }
  ];

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{t('exc.hint')}</p>
      <ResponsiveList
        rows={shown}
        columns={columns}
        rowKey={(e) => e.id}
        empty={items.length ? t('exc.noMatch') : t('exc.empty')}
        emptyIcon={
          <CalendarRemove size={40} color="currentColor" variant="Linear" />
        }
        actions={[
          {
            label: t('exc.edit'),
            ariaLabel: (e) => `${t('exc.edit')}: ${e.name}`,
            onPress: onEdit
          },
          {
            label: t('exc.delete'),
            ariaLabel: (e) => `${t('exc.delete')}: ${e.name}`,
            danger: true,
            onPress: remove
          }
        ]}
      />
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
      placement="auto"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span className="text-lg font-semibold">
            {editing ? t('exc.editTitle') : t('exc.add')}
          </span>
          {editing && (
            <span className="text-sm font-normal text-muted-foreground">
              {editing.name}
            </span>
          )}
        </ModalHeader>
        <ModalBody className="gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              type="date"
              label={t('exc.from')}
              labelPlacement="outside"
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
              labelPlacement="outside"
              value={end}
              min={start}
              onValueChange={setEnd}
              variant="bordered"
            />
          </div>
          <Textarea
            label={t('exc.reason')}
            labelPlacement="outside"
            placeholder={t('exc.reasonPlaceholder')}
            value={reason}
            onValueChange={setReason}
            variant="bordered"
            minRows={2}
            maxLength={255}
          />
          {!editing && (
            <div className="rounded-2xl border border-border">
              <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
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
                  variant="bordered"
                  className="w-full sm:ml-auto sm:w-56"
                  aria-label={t('exc.findPerson')}
                  placeholder={t('exc.findPerson')}
                  value={q}
                  onValueChange={setQ}
                  startContent={
                    <SearchNormal1
                      size={16}
                      color="currentColor"
                      className="text-muted-foreground"
                    />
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
                      className="flex min-h-10 cursor-pointer items-center gap-3 px-3 py-1.5 hover:bg-gray-50 dark:hover:bg-white/5"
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
                      <span className="min-w-0 truncate text-sm text-foreground">
                        {p.name}
                      </span>
                      <span className="ml-auto min-w-0 truncate text-xs text-muted-foreground">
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
          <Button variant="secondary" onClick={onClose}>
            {t('exc.cancel')}
          </Button>
          <Button loading={saving} disabled={!valid} onClick={save}>
            {t('exc.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
