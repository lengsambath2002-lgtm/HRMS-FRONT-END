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
} from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { PanelSkeleton } from '@/components/ui/skeletons';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Badge } from '@/components/ui/badge';
import { ErrorState } from '@/components/ui/error-state';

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

  if (error && !rows) return <ErrorState message={error} onRetry={load} />;
  if (!rows) return <PanelSkeleton rows={4} />;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 text-sm text-muted-foreground">
          {t('ltypes.hint')}
        </p>
        <Button
          type="button"
          onClick={() =>
            setDraft({ custom: true, name: '', description: '', days: '0' })
          }
        >
          <Add size={18} color="currentColor" aria-hidden />
          {t('ltypes.add')}
        </Button>
      </div>

      <ul className="divide-y divide-border rounded-2xl border border-border">
        {rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3"
          >
            <Switch
              color="success"
              isSelected={row.enabled}
              isDisabled={busy === row.id}
              onValueChange={(on) => toggle(row, on)}
              aria-label={t('ltypes.offer', { name: row.name })}
            />
            <div className="min-w-0 flex-1 basis-48">
              <div
                className={`flex flex-wrap items-center gap-2 text-sm font-semibold ${
                  row.enabled ? 'text-foreground' : 'text-muted-foreground'
                }`}
              >
                <span className="break-words">{row.name}</span>
                {row.custom ? (
                  <Badge tone="brand">{t('ltypes.custom')}</Badge>
                ) : (
                  <Badge tone="neutral">{t('ltypes.standard')}</Badge>
                )}
              </div>
              {row.description && (
                <p className="text-xs text-muted-foreground">
                  {row.description}
                </p>
              )}
            </div>
            <div className="min-w-[5rem] text-right">
              <p
                className={`text-lg font-semibold tabular-nums ${
                  row.enabled ? 'text-foreground' : 'text-muted-foreground'
                }`}
              >
                {row.defaultBalanceDay}
              </p>
              <p className="text-xs text-muted-foreground">
                {t('ltypes.daysPerYear')}
              </p>
            </div>
            <div className="flex gap-1">
              <IconButton
                label={`${t('ltypes.edit')}: ${row.name}`}
                icon={<Edit2 size={18} color="currentColor" />}
                onClick={() =>
                  setDraft({
                    id: row.id,
                    custom: !!row.custom,
                    name: row.name,
                    description: row.description || '',
                    days: String(row.defaultBalanceDay ?? 0)
                  })
                }
              />
              {row.custom && (
                <IconButton
                  label={`${t('ltypes.delete')}: ${row.name}`}
                  variant="danger"
                  icon={<Trash size={18} color="currentColor" />}
                  disabled={busy === row.id}
                  onClick={() => remove(row)}
                />
              )}
            </div>
          </li>
        ))}
      </ul>

      <Modal
        isOpen={!!draft}
        onOpenChange={(o) => !o && setDraft(null)}
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader>
            {draft?.id ? t('ltypes.editTitle') : t('ltypes.add')}
          </ModalHeader>
          <ModalBody className="gap-4">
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
              labelPlacement="outside"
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
              labelPlacement="outside"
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
              labelPlacement="outside"
            />
          </ModalBody>
          <ModalFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setDraft(null)}
            >
              {t('ltypes.cancel')}
            </Button>
            <Button
              type="button"
              loading={saving}
              disabled={!draft?.name.trim() || !daysValid}
              onClick={save}
            >
              {t('ltypes.save')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}
