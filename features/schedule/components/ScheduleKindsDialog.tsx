'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useState } from 'react';
import {
  Button,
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
import { Add, Edit2, TickCircle, Trash } from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  deleteScheduleKind,
  saveScheduleKind,
  ScheduleKind,
  scheduleKinds
} from '@/features/schedule/api/schedules';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';

export const kindLabel = (
  k: Pick<ScheduleKind, 'name' | 'basis'> | null | undefined,
  t: (k: string) => string
) => (!k ? '' : k.name?.trim() ? k.name : t(`attops.type.${k.basis}`));

type Row = {
  id?: number;
  name: string;
  basis: 'FULL_TIME' | 'PART_TIME' | 'FLEXIBLE';
};

/** Add, rename and delete the company's kinds of schedule. */
export default function ScheduleKindsDialog({
  isOpen,
  onClose,
  onChanged
}: {
  isOpen: boolean;
  onClose: () => void;
  onChanged?: (list: ScheduleKind[]) => void;
}) {
  const { t } = useI18n();
  const [kinds, setKinds] = useState<ScheduleKind[] | null>(null);
  const [edit, setEdit] = useState<Row | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setEdit(null);
    scheduleKinds()
      .then((r) => setKinds(r.data.payload))
      .catch((e) => toast.error(errorMessage(e)));
  }, [isOpen]);

  const update = (list: ScheduleKind[]) => {
    setKinds(list);
    onChanged?.(list);
  };
  const save = async () => {
    if (!edit) return;
    setSaving(true);
    try {
      const r = await saveScheduleKind({
        id: edit.id,
        name: edit.name.trim(),
        basis: edit.basis
      });
      update(r.data.payload);
      toast.success(
        edit.id
          ? t('kinds.saved', { name: edit.name })
          : t('kinds.added', { name: edit.name })
      );
      setEdit(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };
  const remove = async (k: ScheduleKind) => {
    if (
      !(await confirmAction(
        t('kinds.deleteConfirm', { name: kindLabel(k, t) })
      ))
    )
      return;
    try {
      const r = await deleteScheduleKind(k.id);
      update(r.data.payload);
      toast.success(t('kinds.deleted', { name: kindLabel(k, t) }));
    } catch (e) {
      toast.error(errorMessage(e), { duration: 6000 });
    }
  };

  const editor = (
    <div className="flex flex-wrap items-end gap-2 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 dark:border-indigo-500/40">
      <Input
        size="sm"
        autoFocus
        label={t('kinds.name')}
        placeholder={t('kinds.namePlaceholder')}
        className="min-w-[180px] flex-1"
        value={edit?.name || ''}
        onValueChange={(v) => setEdit((e) => e && { ...e, name: v })}
        onKeyDown={(e) => e.key === 'Enter' && edit?.name.trim() && save()}
      />
      <Select
        size="sm"
        label={t('kinds.basis')}
        className="w-40"
        selectedKeys={new Set([edit?.basis || 'FULL_TIME'])}
        onSelectionChange={(k) =>
          setEdit(
            (e) =>
              e && {
                ...e,
                basis: (Array.from(k)[0] as Row['basis']) || 'FULL_TIME'
              }
          )
        }
      >
        <SelectItem key="FULL_TIME">{t('attops.type.FULL_TIME')}</SelectItem>
        <SelectItem key="PART_TIME">{t('attops.type.PART_TIME')}</SelectItem>
        <SelectItem key="FLEXIBLE">{t('attops.type.FLEXIBLE')}</SelectItem>
      </Select>
      <Button
        size="sm"
        color="primary"
        className="bg-indigo-600"
        isLoading={saving}
        isDisabled={!edit?.name.trim()}
        onPress={save}
        startContent={!saving && <TickCircle size={16} color="currentColor" />}
      >
        {t('kinds.save')}
      </Button>
      <Button size="sm" variant="light" onPress={() => setEdit(null)}>
        {t('kinds.cancel')}
      </Button>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col">
          {t('kinds.title')}
          <span className="text-sm font-normal text-slate-500 dark:text-gray-400">
            {t('kinds.hint')}
          </span>
        </ModalHeader>
        <ModalBody className="gap-2">
          {!kinds ? (
            // one row per kind
            <Loading className="space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-[60px] w-full rounded-xl" />
              ))}
            </Loading>
          ) : (
            kinds.map((k) =>
              edit?.id === k.id ? (
                <div key={k.id}>{editor}</div>
              ) : (
                <div
                  key={k.id}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 dark:border-gray-800"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-900 dark:text-white">
                      {kindLabel(k, t)}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-gray-400">
                      {t('kinds.basedOn', {
                        basis: t(`attops.type.${k.basis}`)
                      })}{' '}
                      ·{' '}
                      {k.schedules === 1
                        ? t('kinds.scheduleOne')
                        : t('kinds.schedules', { n: k.schedules })}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="light"
                    isIconOnly
                    aria-label={t('kinds.edit')}
                    onPress={() =>
                      setEdit({
                        id: k.id,
                        name: kindLabel(k, t),
                        basis: k.basis
                      })
                    }
                  >
                    <Edit2 size={16} color="currentColor" />
                  </Button>
                  <Button
                    size="sm"
                    variant="light"
                    color="danger"
                    isIconOnly
                    aria-label={t('kinds.delete')}
                    onPress={() => remove(k)}
                  >
                    <Trash size={16} color="currentColor" />
                  </Button>
                </div>
              )
            )
          )}
          {edit && !edit.id && editor}
        </ModalBody>
        <ModalFooter>
          {!edit && (
            <Button
              variant="flat"
              color="primary"
              className="mr-auto"
              startContent={<Add size={16} color="currentColor" />}
              onPress={() => setEdit({ name: '', basis: 'FULL_TIME' })}
            >
              {t('kinds.add')}
            </Button>
          )}
          <Button variant="light" onPress={onClose}>
            {t('kinds.close')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
