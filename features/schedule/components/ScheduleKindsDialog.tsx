'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useState } from 'react';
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
import { Add, Edit2, TickCircle, Trash } from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  deleteScheduleKind,
  saveScheduleKind,
  ScheduleKind,
  scheduleKinds
} from '@/features/schedule/api/schedules';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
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
    <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-primary/30 bg-primary-soft p-3">
      <Input
        autoFocus
        variant="bordered"
        labelPlacement="outside"
        label={t('kinds.name')}
        placeholder={t('kinds.namePlaceholder')}
        className="min-w-[180px] flex-1"
        value={edit?.name || ''}
        onValueChange={(v) => setEdit((e) => e && { ...e, name: v })}
        onKeyDown={(e) => e.key === 'Enter' && edit?.name.trim() && save()}
      />
      <Select
        variant="bordered"
        labelPlacement="outside"
        label={t('kinds.basis')}
        className="min-w-[160px] flex-1 sm:max-w-[200px]"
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
      <div className="flex gap-2">
        <Button variant="ghost" onClick={() => setEdit(null)}>
          {t('kinds.cancel')}
        </Button>
        <Button loading={saving} disabled={!edit?.name.trim()} onClick={save}>
          {!saving && <TickCircle size={18} color="currentColor" />}
          {t('kinds.save')}
        </Button>
      </div>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      placement="auto"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-1">
          <span className="text-lg font-semibold">{t('kinds.title')}</span>
          <span className="text-sm font-normal text-muted-foreground">
            {t('kinds.hint')}
          </span>
        </ModalHeader>
        <ModalBody className="gap-2">
          {!kinds ? (
            // one row per kind
            <Loading className="space-y-2">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-[60px] w-full rounded-2xl" />
              ))}
            </Loading>
          ) : (
            <>
              {kinds.length > 0 && (
                <ul className="space-y-2">
                  {kinds.map((k) =>
                    edit?.id === k.id ? (
                      <li key={k.id}>{editor}</li>
                    ) : (
                      <li
                        key={k.id}
                        className="flex min-h-[60px] items-center gap-2 rounded-2xl border border-border px-4 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-medium text-foreground">
                            {kindLabel(k, t)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {t('kinds.basedOn', {
                              basis: t(`attops.type.${k.basis}`)
                            })}{' '}
                            ·{' '}
                            {k.schedules === 1
                              ? t('kinds.scheduleOne')
                              : t('kinds.schedules', { n: k.schedules })}
                          </p>
                        </div>
                        <IconButton
                          label={`${t('kinds.edit')}: ${kindLabel(k, t)}`}
                          icon={<Edit2 size={18} color="currentColor" />}
                          onClick={() =>
                            setEdit({
                              id: k.id,
                              name: kindLabel(k, t),
                              basis: k.basis
                            })
                          }
                        />
                        <IconButton
                          label={`${t('kinds.delete')}: ${kindLabel(k, t)}`}
                          variant="danger"
                          icon={<Trash size={18} color="currentColor" />}
                          onClick={() => remove(k)}
                        />
                      </li>
                    )
                  )}
                </ul>
              )}
            </>
          )}
          {edit && !edit.id && editor}
        </ModalBody>
        <ModalFooter className="flex-wrap">
          {!edit && (
            <Button
              variant="secondary"
              className="mr-auto"
              onClick={() => setEdit({ name: '', basis: 'FULL_TIME' })}
            >
              <Add size={18} color="currentColor" />
              {t('kinds.add')}
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            {t('kinds.close')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
