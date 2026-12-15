'use client';
/**
 * Settings → Request forms (HR): the forms employees can send (allowance, sport, business trip,
 * attendance correction, ...). Make one from a template or from scratch, edit, switch off, reorder,
 * delete. Requests already sent keep their own copy of the form.
 */
import { useCallback, useEffect, useState } from 'react';
import { Add, ArrowDown2, ArrowUp2, Edit2, Trash } from 'iconsax-react';
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader,
  Switch
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { confirmAction } from '@/components/ui/confirm';
import { PanelSkeleton } from '@/components/ui/skeletons';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { errorMessage } from '@/features/employees/api/management';
import {
  deleteForm,
  getAllForms,
  RequestForm,
  reorderForms,
  saveForm
} from '@/features/requests/api/forms';
import FormEditor, { Draft } from './FormEditor';
import { formTemplates } from './formTemplates';
import { FormIcon } from './formLook';

export default function RequestFormsManager() {
  const { t } = useI18n();
  const [forms, setForms] = useState<RequestForm[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [picking, setPicking] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  const load = useCallback(() => {
    setFailed(false);
    getAllForms()
      .then((r) => setForms(r.data.payload ?? []))
      .catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);

  const hasCorrection = !!forms?.some(
    (f) => f.kind === 'ATTENDANCE_CORRECTION'
  );

  const edit = (f: RequestForm) =>
    setDraft({
      id: f.id,
      kind: f.kind,
      name: f.name,
      description: f.description ?? '',
      icon: f.icon ?? 'document',
      color: f.color ?? '#4F46E5',
      active: f.active,
      fields: f.fields
    });

  const toggle = async (f: RequestForm, active: boolean) => {
    setForms((l) => l?.map((x) => (x.id === f.id ? { ...x, active } : x)) ?? l);
    try {
      await saveForm(f.id, { active });
    } catch (e) {
      toast.error(errorMessage(e, t('forms.edit.saveFailed')));
      load();
    }
  };

  const remove = async (f: RequestForm) => {
    if (
      !(await confirmAction(t('forms.manage.deleteConfirm', { name: f.name }), {
        confirmLabel: t('forms.manage.delete'),
        danger: true
      }))
    )
      return;
    try {
      await deleteForm(f.id);
      setForms((l) => l?.filter((x) => x.id !== f.id) ?? l);
      toast.success(t('forms.manage.deleted', { name: f.name }));
    } catch (e) {
      toast.error(errorMessage(e, t('forms.edit.saveFailed')));
    }
  };

  const move = async (i: number, by: number) => {
    if (!forms) return;
    const next = [...forms];
    const [x] = next.splice(i, 1);
    next.splice(i + by, 0, x);
    setForms(next);
    try {
      await reorderForms(next.map((f) => f.id));
    } catch {
      load();
    }
  };

  if (failed)
    return (
      <div className="rounded-2xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-500">
        {t('forms.loadFailed')}{' '}
        <button
          type="button"
          onClick={load}
          className="font-medium text-indigo-600 underline"
        >
          {t('forms.retry')}
        </button>
      </div>
    );
  if (!forms) return <PanelSkeleton />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-gray-500">
          {t('forms.manage.intro')}
        </p>
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          <Add size={18} color="currentColor" />
          {t('forms.manage.new')}
        </button>
      </div>

      {forms.length === 0 ? (
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="w-full rounded-2xl border border-dashed border-gray-300 p-10 text-center text-sm text-gray-500 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800"
        >
          {t('forms.manage.empty')}
        </button>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-2xl border border-gray-100 dark:divide-gray-800 dark:border-gray-800">
          {forms.map((f, i) => (
            <li
              key={f.id}
              className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap"
            >
              <FormIcon icon={f.icon} color={f.color} />
              <div className="min-w-0 flex-1">
                <p
                  className={`font-medium ${
                    f.active ? 'text-gray-900 dark:text-white' : 'text-gray-400'
                  }`}
                >
                  {f.name}
                  {f.kind === 'ATTENDANCE_CORRECTION' && (
                    <span className="ml-2 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700 dark:bg-sky-500/10 dark:text-sky-300">
                      {t('forms.manage.fixesAttendance')}
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-gray-500">
                  {t('forms.manage.fieldCount', { n: f.fields.length })}
                  {f.description ? ` · ${f.description}` : ''}
                </p>
              </div>
              <Switch
                size="sm"
                isSelected={f.active}
                onValueChange={(v) => toggle(f, v)}
                aria-label={t('forms.manage.activeOne', { name: f.name })}
              >
                <span className="text-sm text-gray-500">
                  {f.active ? t('forms.manage.on') : t('forms.manage.off')}
                </span>
              </Switch>
              <div className="flex items-center">
                <Btn
                  label={t('forms.edit.up')}
                  disabled={i === 0}
                  onPress={() => move(i, -1)}
                >
                  <ArrowUp2 size={16} color="currentColor" />
                </Btn>
                <Btn
                  label={t('forms.edit.down')}
                  disabled={i === forms.length - 1}
                  onPress={() => move(i, 1)}
                >
                  <ArrowDown2 size={16} color="currentColor" />
                </Btn>
                <Btn
                  label={t('forms.manage.editOne', { name: f.name })}
                  onPress={() => edit(f)}
                >
                  <Edit2 size={16} color="currentColor" />
                </Btn>
                <Btn
                  label={t('forms.manage.deleteOne', { name: f.name })}
                  danger
                  onPress={() => remove(f)}
                >
                  <Trash size={16} color="currentColor" />
                </Btn>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={picking}
        onOpenChange={setPicking}
        size="2xl"
        placement="center"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader>{t('forms.manage.pickTitle')}</ModalHeader>
          <ModalBody className="pb-6">
            <div className="grid gap-3 sm:grid-cols-2">
              {formTemplates(t).map((tpl) => {
                const taken =
                  tpl.kind === 'ATTENDANCE_CORRECTION' && hasCorrection;
                return (
                  <button
                    key={tpl.key}
                    type="button"
                    disabled={taken}
                    onClick={() => {
                      setPicking(false);
                      setDraft({
                        id: null,
                        kind: tpl.kind,
                        name: tpl.name,
                        description: tpl.description,
                        icon: tpl.icon,
                        color: tpl.color,
                        active: true,
                        fields: tpl.fields
                      });
                    }}
                    className="flex items-start gap-3 rounded-2xl border border-gray-200 p-4 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-700 dark:hover:bg-gray-800"
                  >
                    <FormIcon icon={tpl.icon} color={tpl.color} />
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {tpl.name || t('forms.tpl.blank')}
                      </span>
                      <span className="mt-0.5 block text-sm text-gray-500">
                        {taken
                          ? t('forms.manage.correctionTaken')
                          : tpl.description || t('forms.tpl.blankDesc')}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </ModalBody>
        </ModalContent>
      </Modal>

      <FormEditor
        draft={draft}
        onClose={() => setDraft(null)}
        onSaved={(saved) =>
          setForms((l) =>
            l?.some((x) => x.id === saved.id)
              ? l.map((x) => (x.id === saved.id ? saved : x))
              : [...(l ?? []), saved]
          )
        }
      />
    </div>
  );
}

function Btn({
  label,
  onPress,
  disabled,
  danger,
  children
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Button
      isIconOnly
      size="sm"
      variant="light"
      aria-label={label}
      title={label}
      isDisabled={disabled}
      onPress={onPress}
      className={danger ? 'text-red-600' : 'text-gray-500'}
    >
      {children}
    </Button>
  );
}
