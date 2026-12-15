'use client';
/**
 * Builds one request form: name, look, and its fields (type, label, required, choices, currency, hint),
 * with a live preview of what employees will fill in. Attendance correction: its day / check-in /
 * check-out fields stay (only their labels change).
 */
import { useEffect, useState } from 'react';
import {
  Button,
  Checkbox,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Switch,
  Textarea
} from '@nextui-org/react';
import { Add, ArrowDown2, ArrowUp2, Lock1, Trash } from 'iconsax-react';
import toast from 'react-hot-toast';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { errorMessage } from '@/features/employees/api/management';
import {
  FIELD_TYPES,
  FieldType,
  FormField,
  FormKind,
  FormValues,
  RequestForm,
  saveForm
} from '@/features/requests/api/forms';
import FormFiller from './FormFiller';
import { FORM_COLORS, FORM_ICONS, FormIcon } from './formLook';

export type Draft = {
  id: number | null;
  kind: FormKind;
  name: string;
  description: string;
  icon: string;
  color: string;
  active: boolean;
  fields: FormField[];
};

const MAX_FIELDS = 30;
const selectCls =
  'h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-700 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200';

/** A key no other field uses (f1, f2, ...), so answers stay attached to their field. */
const newKey = (fields: FormField[]) => {
  let i = fields.length + 1;
  while (fields.some((f) => f.key === `f${i}`)) i++;
  return `f${i}`;
};

export default function FormEditor({
  draft: start,
  onClose,
  onSaved
}: {
  draft: Draft | null;
  onClose: () => void;
  onSaved: (f: RequestForm) => void;
}) {
  const { t } = useI18n();
  const [d, setD] = useState<Draft | null>(start);
  const [preview, setPreview] = useState<FormValues>({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setD(start);
    setPreview({});
    setTried(false);
  }, [start]);
  if (!d) return null;

  const set = (patch: Partial<Draft>) => setD({ ...d, ...patch });
  const setField = (i: number, patch: Partial<FormField>) =>
    set({ fields: d.fields.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  const move = (i: number, by: number) => {
    const next = [...d.fields];
    const [x] = next.splice(i, 1);
    next.splice(i + by, 0, x);
    set({ fields: next });
  };

  const fieldError = (f: FormField) =>
    !f.label.trim()
      ? t('forms.edit.labelNeeded')
      : f.type === 'SELECT' && !(f.options ?? []).some((o) => o.trim())
      ? t('forms.edit.optionsNeeded')
      : '';
  const nameError = !d.name.trim() ? t('forms.edit.nameNeeded') : '';
  const invalid =
    !!nameError || d.fields.some((f) => fieldError(f)) || !d.fields.length;

  const save = async () => {
    setTried(true);
    if (invalid) return;
    setBusy(true);
    try {
      const res = await saveForm(d.id, {
        kind: d.kind,
        name: d.name.trim(),
        description: d.description.trim(),
        icon: d.icon,
        color: d.color,
        active: d.active,
        fields: d.fields.map((f) => ({
          ...f,
          options:
            f.type === 'SELECT'
              ? (f.options ?? []).map((o) => o.trim()).filter(Boolean)
              : undefined,
          currency: f.type === 'AMOUNT' ? f.currency || 'USD' : undefined
        }))
      });
      toast.success(t('forms.edit.saved', { name: d.name.trim() }));
      onSaved(res.data.payload);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, t('forms.edit.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen
      onOpenChange={(o) => !o && onClose()}
      size="5xl"
      scrollBehavior="inside"
      placement="center"
      isDismissable={false}
    >
      <ModalContent>
        <ModalHeader>
          {d.id ? t('forms.edit.editTitle') : t('forms.edit.newTitle')}
        </ModalHeader>
        <ModalBody>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
            {/* ---------------------------------------------------------------- builder */}
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <Input
                  label={t('forms.edit.name')}
                  labelPlacement="outside"
                  placeholder={t('forms.edit.namePh')}
                  isRequired
                  maxLength={80}
                  value={d.name}
                  onValueChange={(v) => set({ name: v })}
                  isInvalid={tried && !!nameError}
                  errorMessage={nameError}
                  validationBehavior="aria"
                />
                <Switch
                  size="sm"
                  isSelected={d.active}
                  onValueChange={(v) => set({ active: v })}
                >
                  {t('forms.edit.active')}
                </Switch>
              </div>
              <Textarea
                label={t('forms.edit.description')}
                labelPlacement="outside"
                placeholder={t('forms.edit.descriptionPh')}
                minRows={2}
                maxLength={300}
                value={d.description}
                onValueChange={(v) => set({ description: v })}
              />

              <div>
                <p className="mb-2 text-sm font-medium">
                  {t('forms.edit.look')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(FORM_ICONS).map((k) => (
                    <button
                      key={k}
                      type="button"
                      aria-label={k}
                      aria-pressed={d.icon === k}
                      onClick={() => set({ icon: k })}
                      className={`rounded-xl p-0.5 ring-2 ${
                        d.icon === k ? 'ring-indigo-500' : 'ring-transparent'
                      }`}
                    >
                      <FormIcon icon={k} color={d.color} size={34} />
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {FORM_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={c}
                      aria-pressed={d.color === c}
                      onClick={() => set({ color: c })}
                      className={`h-7 w-7 rounded-full ring-2 ring-offset-2 dark:ring-offset-gray-900 ${
                        d.color === c
                          ? 'ring-gray-800 dark:ring-white'
                          : 'ring-transparent'
                      }`}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-medium">
                    {t('forms.edit.fields')}{' '}
                    <span className="text-gray-400">
                      ({d.fields.length}/{MAX_FIELDS})
                    </span>
                  </p>
                </div>
                {d.kind === 'ATTENDANCE_CORRECTION' && (
                  <p className="mb-3 rounded-xl bg-sky-50 px-3 py-2 text-sm text-sky-800 dark:bg-sky-500/10 dark:text-sky-300">
                    {t('forms.edit.correctionNote')}
                  </p>
                )}
                <ol className="space-y-3">
                  {d.fields.map((f, i) => {
                    const err = tried ? fieldError(f) : '';
                    return (
                      <li
                        key={f.key}
                        className={`rounded-2xl border p-3 ${
                          err
                            ? 'border-red-300'
                            : 'border-gray-200 dark:border-gray-700'
                        }`}
                      >
                        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_170px_auto]">
                          <input
                            aria-label={t('forms.edit.label')}
                            placeholder={t('forms.edit.label')}
                            value={f.label}
                            maxLength={120}
                            onChange={(e) =>
                              setField(i, { label: e.target.value })
                            }
                            className={selectCls}
                          />
                          {f.fixed ? (
                            <span className="flex h-10 items-center gap-1.5 rounded-xl bg-gray-50 px-3 text-sm text-gray-500 dark:bg-gray-800">
                              <Lock1 size={14} color="currentColor" />
                              {t(`forms.type.${f.type}`)}
                            </span>
                          ) : (
                            <select
                              aria-label={t('forms.edit.type')}
                              value={f.type}
                              onChange={(e) =>
                                setField(i, {
                                  type: e.target.value as FieldType
                                })
                              }
                              className={selectCls}
                            >
                              {FIELD_TYPES.map((ty) => (
                                <option key={ty} value={ty}>
                                  {t(`forms.type.${ty}`)}
                                </option>
                              ))}
                            </select>
                          )}
                          <div className="flex items-center justify-end gap-0.5">
                            <IconBtn
                              label={t('forms.edit.up')}
                              disabled={i === 0}
                              onPress={() => move(i, -1)}
                            >
                              <ArrowUp2 size={16} color="currentColor" />
                            </IconBtn>
                            <IconBtn
                              label={t('forms.edit.down')}
                              disabled={i === d.fields.length - 1}
                              onPress={() => move(i, 1)}
                            >
                              <ArrowDown2 size={16} color="currentColor" />
                            </IconBtn>
                            <IconBtn
                              label={t('forms.edit.remove')}
                              danger
                              disabled={!!f.fixed}
                              onPress={() =>
                                set({
                                  fields: d.fields.filter((_, j) => j !== i)
                                })
                              }
                            >
                              <Trash size={16} color="currentColor" />
                            </IconBtn>
                          </div>
                        </div>
                        {f.type === 'SELECT' && (
                          <textarea
                            aria-label={t('forms.edit.options')}
                            placeholder={t('forms.edit.optionsPh')}
                            rows={3}
                            value={(f.options ?? []).join('\n')}
                            onChange={(e) =>
                              setField(i, {
                                options: e.target.value.split('\n')
                              })
                            }
                            className="mt-2 w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                          />
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                          <Checkbox
                            size="sm"
                            isSelected={!!f.required}
                            isDisabled={f.fixed && f.key === 'date'}
                            onValueChange={(v) => setField(i, { required: v })}
                          >
                            {t('forms.edit.required')}
                          </Checkbox>
                          {f.type === 'AMOUNT' && (
                            <select
                              aria-label={t('forms.edit.currency')}
                              value={f.currency || 'USD'}
                              onChange={(e) =>
                                setField(i, {
                                  currency: e.target.value as 'USD' | 'KHR'
                                })
                              }
                              className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-sm dark:border-gray-700 dark:bg-gray-900"
                            >
                              <option value="USD">USD ($)</option>
                              <option value="KHR">KHR (៛)</option>
                            </select>
                          )}
                          <input
                            aria-label={t('forms.edit.help')}
                            placeholder={t('forms.edit.help')}
                            value={f.help ?? ''}
                            maxLength={200}
                            onChange={(e) =>
                              setField(i, { help: e.target.value })
                            }
                            className="h-8 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 text-sm text-gray-600 hover:border-gray-200 focus:border-gray-300 dark:text-gray-300"
                          />
                        </div>
                        {err && (
                          <p className="mt-1 text-xs text-danger">{err}</p>
                        )}
                      </li>
                    );
                  })}
                </ol>
                <button
                  type="button"
                  disabled={d.fields.length >= MAX_FIELDS}
                  onClick={() =>
                    set({
                      fields: [
                        ...d.fields,
                        {
                          key: newKey(d.fields),
                          label: '',
                          type: 'TEXT',
                          required: false
                        }
                      ]
                    })
                  }
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-gray-300 py-2.5 text-sm font-medium text-indigo-600 hover:bg-indigo-50/50 disabled:opacity-40 dark:border-gray-700 dark:hover:bg-gray-800"
                >
                  <Add size={18} color="currentColor" />
                  {t('forms.edit.addField')}
                </button>
                {tried && !d.fields.length && (
                  <p className="mt-1 text-xs text-danger">
                    {t('forms.edit.fieldNeeded')}
                  </p>
                )}
              </div>
            </div>

            {/* ---------------------------------------------------------------- preview */}
            <aside className="lg:sticky lg:top-0 lg:self-start">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                {t('forms.edit.preview')}
              </p>
              <div className="rounded-2xl border border-gray-200 bg-gray-50/60 p-4 dark:border-gray-700 dark:bg-gray-800/40">
                <div className="mb-4 flex items-center gap-3">
                  <FormIcon icon={d.icon} color={d.color} size={36} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {d.name || t('forms.edit.namePh')}
                    </p>
                    {d.description && (
                      <p className="text-xs text-gray-500">{d.description}</p>
                    )}
                  </div>
                </div>
                <FormFiller
                  fields={d.fields.filter((f) => f.label.trim())}
                  values={preview}
                  onChange={setPreview}
                  readOnly
                />
              </div>
            </aside>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            color="primary"
            className="bg-indigo-600"
            isLoading={busy}
            onPress={save}
          >
            {t('forms.edit.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function IconBtn({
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
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onPress}
      className={`rounded-lg p-2 disabled:opacity-30 ${
        danger
          ? 'text-red-600 hover:bg-red-50'
          : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800'
      }`}
    >
      {children}
    </button>
  );
}
