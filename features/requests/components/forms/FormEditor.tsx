'use client';
/**
 * Builds one request form: name, look, and its fields (type, label, required, choices, currency, hint),
 * with a live preview of what employees will fill in. Attendance correction: its day / check-in /
 * check-out fields stay (only their labels change).
 */
import { useEffect, useState } from 'react';
import {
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
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { INPUT_CLASSES } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { errorMessage } from '@/features/employees/api/management';
import {
  FIELD_TYPES,
  FieldType,
  FormField,
  FormKind,
  FormValues,
  optionValue,
  RequestForm,
  saveForm
} from '@/features/requests/api/forms';
import FormFiller from './FormFiller';
import { REQUEST_MODAL_CLASSES } from '../modalLook';
import {
  FORM_COLORS,
  FORM_COLOR_NAMES,
  FORM_ICONS,
  FormIcon
} from './formLook';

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

/** A built-in form's own field (leave type, dates, attendance day, ...): type, choices and place stay. */
const locked = (f: FormField) => !!f.fixed || !!f.system;
const selectCls = INPUT_CLASSES;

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
      : f.type === 'SELECT' &&
        !locked(f) &&
        !(f.options ?? []).some((o) => optionValue(o).trim())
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
        // a new form is always one of HR's own (CUSTOM); leave, overtime and attendance correction are built in
        ...(d.id ? {} : { kind: 'CUSTOM' as const }),
        name: d.name.trim(),
        description: d.description.trim(),
        icon: d.icon,
        color: d.color,
        active: d.active,
        fields: d.fields.map((f) =>
          // a built-in field: only its label, hint and place can change
          locked(f)
            ? ({ key: f.key, label: f.label.trim(), help: f.help } as FormField)
            : {
                ...f,
                options:
                  f.type === 'SELECT'
                    ? (f.options ?? [])
                        .map((o) => optionValue(o).trim())
                        .filter(Boolean)
                    : undefined,
                currency: f.type === 'AMOUNT' ? f.currency || 'USD' : undefined
              }
        )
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
      placement="auto"
      isDismissable={false}
      classNames={REQUEST_MODAL_CLASSES}
    >
      <ModalContent>
        <ModalHeader className="pr-12 text-lg font-semibold">
          {d.id ? t('forms.edit.editTitle') : t('forms.edit.newTitle')}
        </ModalHeader>
        <ModalBody>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
            {/* ---------------------------------------------------------------- builder */}
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <Input
                  label={t('forms.edit.name')}
                  variant="bordered"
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
                variant="bordered"
                labelPlacement="outside"
                placeholder={t('forms.edit.descriptionPh')}
                minRows={2}
                maxLength={300}
                value={d.description}
                onValueChange={(v) => set({ description: v })}
              />

              <div>
                <p className="mb-2 text-sm font-semibold text-foreground">
                  {t('forms.edit.look')}
                </p>
                {/* names come from forms.icon.* / forms.color.*, never the internal key or hex */}
                <div
                  role="group"
                  aria-label={t('forms.edit.iconGroup')}
                  className="flex flex-wrap gap-1"
                >
                  {Object.keys(FORM_ICONS).map((k) => (
                    <button
                      key={k}
                      type="button"
                      aria-label={t(`forms.icon.${k}`)}
                      title={t(`forms.icon.${k}`)}
                      aria-pressed={d.icon === k}
                      onClick={() => set({ icon: k })}
                      className={`rounded-lg p-0.5 ring-2 transition-colors focus-visible:outline-none focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                        d.icon === k
                          ? 'ring-primary'
                          : 'ring-transparent focus-visible:ring-ring'
                      }`}
                    >
                      <FormIcon icon={k} color={d.color} size={36} />
                    </button>
                  ))}
                </div>
                <div
                  role="group"
                  aria-label={t('forms.edit.colorGroup')}
                  className="mt-2 flex flex-wrap gap-1"
                >
                  {FORM_COLORS.map((c, ci) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={t(`forms.color.${FORM_COLOR_NAMES[ci]}`)}
                      title={t(`forms.color.${FORM_COLOR_NAMES[ci]}`)}
                      aria-pressed={d.color === c}
                      onClick={() => set({ color: c })}
                      className="flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        aria-hidden
                        className={`h-7 w-7 rounded-full ring-2 ring-offset-2 ring-offset-background ${
                          d.color === c ? 'ring-foreground' : 'ring-transparent'
                        }`}
                        style={{ background: c }}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold text-foreground">
                    {t('forms.edit.fields')}{' '}
                    <span className="font-normal tabular-nums text-muted-foreground">
                      ({d.fields.length}/{MAX_FIELDS})
                    </span>
                  </p>
                </div>
                {d.kind === 'ATTENDANCE_CORRECTION' ? (
                  <p className="mb-3 rounded-lg bg-info-soft px-3 py-2 text-sm text-info-text">
                    {t('forms.edit.correctionNote')}
                  </p>
                ) : (
                  d.kind !== 'CUSTOM' && (
                    <p className="mb-3 rounded-lg bg-info-soft px-3 py-2 text-sm text-info-text">
                      {t('req.builtInNote')}
                    </p>
                  )
                )}
                <ol className="space-y-3">
                  {d.fields.map((f, i) => {
                    const err = tried ? fieldError(f) : '';
                    return (
                      <li
                        key={f.key}
                        className={`rounded-2xl border bg-background p-3 ${
                          err ? 'border-red-500' : 'border-border'
                        }`}
                      >
                        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(170px,auto)_auto]">
                          <input
                            aria-label={t('forms.edit.label')}
                            placeholder={t('forms.edit.label')}
                            value={f.label}
                            maxLength={120}
                            onChange={(e) =>
                              setField(i, { label: e.target.value })
                            }
                            aria-invalid={
                              err && !f.label.trim() ? true : undefined
                            }
                            className={selectCls}
                          />
                          {locked(f) ? (
                            <span className="flex min-h-10 items-center gap-1.5 rounded-lg bg-neutral-soft px-3 text-sm text-neutral-text">
                              <Lock1
                                size={14}
                                color="currentColor"
                                aria-hidden
                              />
                              {t(`forms.type.${f.type}`)}
                            </span>
                          ) : (
                            <NativeSelect
                              aria-label={t('forms.edit.type')}
                              value={f.type}
                              onChange={(e) =>
                                setField(i, {
                                  type: e.target.value as FieldType
                                })
                              }
                            >
                              {FIELD_TYPES.map((ty) => (
                                <option key={ty} value={ty}>
                                  {t(`forms.type.${ty}`)}
                                </option>
                              ))}
                            </NativeSelect>
                          )}
                          <div className="flex items-center justify-end gap-0.5">
                            <IconButton
                              label={t('forms.edit.up')}
                              disabled={i === 0}
                              onClick={() => move(i, -1)}
                              icon={<ArrowUp2 size={16} color="currentColor" />}
                            />
                            <IconButton
                              label={t('forms.edit.down')}
                              disabled={i === d.fields.length - 1}
                              onClick={() => move(i, 1)}
                              icon={
                                <ArrowDown2 size={16} color="currentColor" />
                              }
                            />
                            <IconButton
                              label={t('forms.edit.remove')}
                              variant="danger"
                              disabled={locked(f)}
                              onClick={() =>
                                set({
                                  fields: d.fields.filter((_, j) => j !== i)
                                })
                              }
                              icon={<Trash size={16} color="currentColor" />}
                            />
                          </div>
                        </div>
                        {f.type === 'SELECT' && !locked(f) && (
                          <textarea
                            aria-label={t('forms.edit.options')}
                            placeholder={t('forms.edit.optionsPh')}
                            rows={3}
                            value={(f.options ?? [])
                              .map(optionValue)
                              .join('\n')}
                            onChange={(e) =>
                              setField(i, {
                                options: e.target.value.split('\n')
                              })
                            }
                            aria-invalid={
                              err && f.label.trim() ? true : undefined
                            }
                            className={cn(INPUT_CLASSES, 'mt-2 h-auto')}
                          />
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                          <Checkbox
                            size="sm"
                            isSelected={!!f.required}
                            isDisabled={
                              (f.fixed && f.key === 'date') || !!f.system
                            }
                            onValueChange={(v) => setField(i, { required: v })}
                          >
                            {t('forms.edit.required')}
                          </Checkbox>
                          {f.type === 'AMOUNT' && (
                            <NativeSelect
                              aria-label={t('forms.edit.currency')}
                              value={f.currency || 'USD'}
                              onChange={(e) =>
                                setField(i, {
                                  currency: e.target.value as 'USD' | 'KHR'
                                })
                              }
                              wrapperClassName="w-auto"
                            >
                              <option value="USD">USD ($)</option>
                              <option value="KHR">KHR (៛)</option>
                            </NativeSelect>
                          )}
                          <input
                            aria-label={t('forms.edit.help')}
                            placeholder={t('forms.edit.help')}
                            value={f.help ?? ''}
                            maxLength={200}
                            onChange={(e) =>
                              setField(i, { help: e.target.value })
                            }
                            className={cn(
                              INPUT_CLASSES,
                              'min-w-0 flex-1 basis-48'
                            )}
                          />
                        </div>
                        {err && (
                          <p
                            role="alert"
                            className="mt-1.5 text-xs font-medium text-danger-text"
                          >
                            {err}
                          </p>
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
                  className="mt-3 inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-input py-2 text-sm font-medium text-primary-text transition-colors duration-150 hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-40"
                >
                  <Add size={18} color="currentColor" aria-hidden />
                  {t('forms.edit.addField')}
                </button>
                {tried && !d.fields.length && (
                  <p
                    role="alert"
                    className="mt-1 text-xs font-medium text-danger-text"
                  >
                    {t('forms.edit.fieldNeeded')}
                  </p>
                )}
              </div>
            </div>

            {/* ---------------------------------------------------------------- preview */}
            <aside className="lg:sticky lg:top-0 lg:self-start">
              <p className="mb-2 text-sm font-semibold text-foreground">
                {t('forms.edit.preview')}
              </p>
              <div className="rounded-2xl border border-border bg-canvas p-4">
                <div className="mb-4 flex items-center gap-3">
                  <FormIcon icon={d.icon} color={d.color} size={40} />
                  <div className="min-w-0">
                    <p className="line-clamp-2 font-semibold text-foreground">
                      {d.name || t('forms.edit.namePh')}
                    </p>
                    {d.description && (
                      <p className="text-xs text-muted-foreground">
                        {d.description}
                      </p>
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
        <ModalFooter className="gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button loading={busy} onClick={save}>
            {t('forms.edit.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
