'use client';
/**
 * Settings → Request forms (HR): every document employees can send. Leave, overtime and attendance correction
 * are built in (rename, recolour, reorder, switch off, relabel their fields and add more; not delete); HR's own
 * forms (allowance, sport, business trip, ...) are made from a template or from scratch. Requests already sent
 * keep their own copy of the form.
 */
import { useCallback, useEffect, useState } from 'react';
import { Add, ArrowDown2, ArrowUp2, Edit2, Trash } from 'iconsax-react';
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalHeader,
  Switch
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/confirm';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { IconButton } from '@/components/ui/icon-button';
import { REQUEST_MODAL_CLASSES } from '../modalLook';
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
import { FORM_COLORS, FormIcon } from './formLook';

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

  const edit = (f: RequestForm) =>
    setDraft({
      id: f.id,
      kind: f.kind,
      name: f.name,
      description: f.description ?? '',
      icon: f.icon ?? 'document',
      color: f.color ?? FORM_COLORS[0],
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
    return <ErrorState message={t('forms.loadFailed')} onRetry={load} />;
  if (!forms) return <PanelSkeleton />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          {t('forms.manage.intro')}
        </p>
        <Button onClick={() => setPicking(true)}>
          <Add size={18} color="currentColor" aria-hidden />
          {t('forms.manage.new')}
        </Button>
      </div>

      {forms.length === 0 ? (
        <EmptyState
          title={t('forms.manage.empty')}
          action={
            <Button variant="secondary" onClick={() => setPicking(true)}>
              <Add size={18} color="currentColor" aria-hidden />
              {t('forms.manage.new')}
            </Button>
          }
        />
      ) : (
        <ul className="divide-y divide-border rounded-2xl border border-border bg-background">
          {forms.map((f, i) => (
            <li
              key={f.id}
              className="flex flex-wrap items-center gap-3 px-4 py-3 sm:flex-nowrap"
            >
              <FormIcon icon={f.icon} color={f.color} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span
                    className={`font-medium ${
                      f.active ? 'text-foreground' : 'text-muted-foreground'
                    }`}
                  >
                    {f.name}
                  </span>
                  {/* off is said in words too, not only by the lighter text */}
                  {!f.active && (
                    <Badge tone="neutral">{t('forms.manage.off')}</Badge>
                  )}
                  {f.kind === 'ATTENDANCE_CORRECTION' && (
                    <Badge tone="info">
                      {t('forms.manage.fixesAttendance')}
                    </Badge>
                  )}
                  {(f.isSystem || f.kind !== 'CUSTOM') && (
                    <Badge tone="neutral">{t('req.builtIn')}</Badge>
                  )}
                </p>
                <p className="line-clamp-1 text-xs text-muted-foreground">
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
                <span className="text-sm text-secondary-fg">
                  {f.active ? t('forms.manage.on') : t('forms.manage.off')}
                </span>
              </Switch>
              <div className="flex items-center">
                <IconButton
                  label={t('forms.edit.up')}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  icon={<ArrowUp2 size={16} color="currentColor" />}
                />
                <IconButton
                  label={t('forms.edit.down')}
                  disabled={i === forms.length - 1}
                  onClick={() => move(i, 1)}
                  icon={<ArrowDown2 size={16} color="currentColor" />}
                />
                <IconButton
                  label={t('forms.manage.editOne', { name: f.name })}
                  onClick={() => edit(f)}
                  icon={<Edit2 size={16} color="currentColor" />}
                />
                {!(f.isSystem || f.kind !== 'CUSTOM') && (
                  <IconButton
                    label={t('forms.manage.deleteOne', { name: f.name })}
                    variant="danger"
                    onClick={() => remove(f)}
                    icon={<Trash size={16} color="currentColor" />}
                  />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={picking}
        onOpenChange={setPicking}
        size="2xl"
        placement="auto"
        scrollBehavior="inside"
        classNames={REQUEST_MODAL_CLASSES}
      >
        <ModalContent>
          <ModalHeader className="pr-12 text-lg font-semibold">
            {t('forms.manage.pickTitle')}
          </ModalHeader>
          <ModalBody className="pb-6">
            <div className="grid gap-3 sm:grid-cols-2">
              {formTemplates(t).map((tpl) => {
                return (
                  <button
                    key={tpl.key}
                    type="button"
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
                    className="flex items-start gap-3 rounded-2xl border border-border bg-background p-4 text-left transition-colors duration-150 hover:border-indigo-300 hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 dark:hover:border-indigo-500/50"
                  >
                    <FormIcon icon={tpl.icon} color={tpl.color} />
                    <span className="min-w-0">
                      <span className="block font-medium text-foreground">
                        {tpl.name || t('forms.tpl.blank')}
                      </span>
                      <span className="mt-0.5 block text-sm text-muted-foreground">
                        {tpl.description || t('forms.tpl.blankDesc')}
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
