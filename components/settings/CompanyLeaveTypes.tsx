'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useState } from 'react';
import {
  Button,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Spinner,
  Switch,
  Textarea
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Add, Edit2, Trash } from 'iconsax-react';
import {
  CompanyLeaveType,
  createCompanyLeaveType,
  deleteCompanyLeaveType,
  errorMessage,
  listCompanyLeaveTypes,
  updateCompanyLeaveType
} from '@/backend/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';

type Draft = {
  id?: string;
  custom: boolean;
  name: string;
  description: string;
  days: string;
};

/**
 * The company's leave types. Standard types can be switched off and given other yearly days;
 * the company can also add its own types, rename them and delete them while nothing uses them.
 */
export default function CompanyLeaveTypes() {
  const { t } = useI18n();
  const [rows, setRows] = useState<CompanyLeaveType[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await listCompanyLeaveTypes();
      setRows(res.data.payload || []);
      setError(null);
    } catch (e) {
      setError(errorMessage(e, t('ltypes.loadFailed')));
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = async (row: CompanyLeaveType, enabled: boolean) => {
    setBusy(row.id);
    try {
      const res = await updateCompanyLeaveType(row.id, { enabled });
      setRows(res.data.payload || []);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (row: CompanyLeaveType) => {
    if (!(await confirmAction(t('ltypes.deleteConfirm', { name: row.name }))))
      return;
    setBusy(row.id);
    try {
      const res = await deleteCompanyLeaveType(row.id);
      setRows(res.data.payload || []);
      toast.success(t('ltypes.deleted', { name: row.name }));
    } catch (e) {
      toast.error(errorMessage(e), { duration: 6000 });
    } finally {
      setBusy(null);
    }
  };

  const days = Number(draft?.days);
  const daysValid =
    !!draft &&
    draft.days.trim() !== '' &&
    !isNaN(days) &&
    days >= 0 &&
    days <= 366;

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const res = draft.id
        ? await updateCompanyLeaveType(draft.id, {
            defaultBalanceDay: days,
            ...(draft.custom
              ? {
                  name: draft.name.trim(),
                  description: draft.description.trim()
                }
              : {})
          })
        : await createCompanyLeaveType({
            name: draft.name.trim(),
            description: draft.description.trim(),
            defaultBalanceDay: days
          });
      setRows(res.data.payload || []);
      toast.success(
        draft.id
          ? t('ltypes.saved', { name: draft.name })
          : t('ltypes.added', { name: draft.name })
      );
      setDraft(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (error) return <p className="text-sm text-red-500">{error}</p>;
  if (!rows)
    return (
      <div className="flex justify-center py-10">
        <Spinner />
      </div>
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-gray-500">{t('ltypes.hint')}</p>
        <Button
          size="sm"
          color="primary"
          className="bg-indigo-600"
          startContent={<Add size={16} color="currentColor" />}
          onPress={() =>
            setDraft({ custom: true, name: '', description: '', days: '0' })
          }
        >
          {t('ltypes.add')}
        </Button>
      </div>

      {rows.map((row) => (
        <div
          key={row.id}
          className="flex flex-wrap items-center gap-4 rounded-xl border px-4 py-3 dark:border-gray-700"
        >
          <Switch
            color="success"
            size="sm"
            isSelected={row.enabled}
            isDisabled={busy === row.id}
            onValueChange={(on) => toggle(row, on)}
            aria-label={t('ltypes.offer', { name: row.name })}
          />
          <div className="min-w-[220px] flex-1">
            <div
              className={`flex items-center gap-2 font-semibold ${
                row.enabled ? '' : 'text-gray-400'
              }`}
            >
              {row.name}
              {row.custom ? (
                <Chip size="sm" variant="flat" color="secondary">
                  {t('ltypes.custom')}
                </Chip>
              ) : (
                <Chip size="sm" variant="flat">
                  {t('ltypes.standard')}
                </Chip>
              )}
            </div>
            {row.description && (
              <p className="text-xs text-gray-500">{row.description}</p>
            )}
          </div>
          <div className="w-28 text-right">
            <p
              className={`text-lg font-semibold tabular-nums ${
                row.enabled
                  ? 'text-gray-900 dark:text-gray-100'
                  : 'text-gray-400'
              }`}
            >
              {row.defaultBalanceDay}
            </p>
            <p className="text-xs text-gray-500">{t('ltypes.daysPerYear')}</p>
          </div>
          <div className="flex gap-1">
            <Button
              size="sm"
              variant="light"
              isIconOnly
              aria-label={t('ltypes.edit')}
              onPress={() =>
                setDraft({
                  id: row.id,
                  custom: !!row.custom,
                  name: row.name,
                  description: row.description || '',
                  days: String(row.defaultBalanceDay ?? 0)
                })
              }
            >
              <Edit2 size={16} color="currentColor" />
            </Button>
            {row.custom && (
              <Button
                size="sm"
                variant="light"
                color="danger"
                isIconOnly
                aria-label={t('ltypes.delete')}
                isDisabled={busy === row.id}
                onPress={() => remove(row)}
              >
                <Trash size={16} color="currentColor" />
              </Button>
            )}
          </div>
        </div>
      ))}

      <Modal isOpen={!!draft} onOpenChange={(o) => !o && setDraft(null)}>
        <ModalContent>
          <ModalHeader>
            {draft?.id ? t('ltypes.editTitle') : t('ltypes.add')}
          </ModalHeader>
          <ModalBody className="gap-3">
            <Input
              label={t('ltypes.name')}
              placeholder={t('ltypes.namePlaceholder')}
              value={draft?.name || ''}
              onValueChange={(v) => setDraft((d) => d && { ...d, name: v })}
              isDisabled={!draft?.custom}
              description={
                !draft?.custom ? t('ltypes.standardLocked') : undefined
              }
              isRequired
              variant="bordered"
            />
            <Textarea
              label={t('ltypes.description')}
              value={draft?.description || ''}
              onValueChange={(v) =>
                setDraft((d) => d && { ...d, description: v })
              }
              isDisabled={!draft?.custom}
              minRows={2}
              variant="bordered"
            />
            <Input
              type="number"
              label={t('ltypes.daysPerYear')}
              description={t('ltypes.daysHint')}
              value={draft?.days || ''}
              onValueChange={(v) => setDraft((d) => d && { ...d, days: v })}
              isInvalid={!!draft && !daysValid}
              min={0}
              max={366}
              variant="bordered"
            />
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={() => setDraft(null)}>
              {t('ltypes.cancel')}
            </Button>
            <Button
              color="primary"
              className="bg-indigo-600"
              isLoading={saving}
              isDisabled={!draft?.name.trim() || !daysValid}
              onPress={save}
            >
              {t('ltypes.save')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
