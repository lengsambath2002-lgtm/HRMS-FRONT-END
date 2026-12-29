'use client';
/**
 * Fills in a request form: one input per field, by its type. Also used as the live preview in the form
 * builder (readOnly = nothing is uploaded there). checkValues() is the same required check the server does
 * first, so most mistakes show before sending.
 */
import { useId, useRef, useState } from 'react';
import {
  Input,
  Radio,
  RadioGroup,
  Select,
  SelectItem,
  Textarea
} from '@nextui-org/react';
import { Danger, DocumentUpload, TickCircle, Trash } from 'iconsax-react';
import toast from 'react-hot-toast';
import { IconButton } from '@/components/ui/icon-button';
import { buildFileUrl, uploadFile } from '@/lib/api/files';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import {
  optionLabel,
  optionValue,
  type FormField,
  type FormValues
} from '@/features/requests/api/forms';

const blank = (v: any) =>
  v === undefined ||
  v === null ||
  (typeof v === 'string' && !v.trim()) ||
  (typeof v === 'object' &&
    !Array.isArray(v) &&
    Object.values(v).every((x) => x === undefined || x === null || x === ''));

/** Field key → message, for required fields left empty and half-filled date ranges. */
export function checkValues(
  fields: FormField[],
  values: FormValues,
  t: (k: string, p?: any) => string
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const f of fields) {
    const v = values[f.key];
    if (blank(v)) {
      // YES_NO: an unanswered field is blank; false ("no") is an answer and passes
      if (f.required)
        errors[f.key] = t(
          f.type === 'YES_NO' ? 'forms.fill.yesNo' : 'forms.fill.required'
        );
      continue;
    }
    if (f.type === 'DATE_RANGE' && (!v.from || !v.to))
      errors[f.key] = t('forms.fill.rangeBoth');
    if (
      f.type === 'DATE_RANGE' &&
      v.from &&
      v.to &&
      String(v.to) < String(v.from)
    )
      errors[f.key] = t('forms.fill.rangeOrder');
    if ((f.type === 'NUMBER' || f.type === 'AMOUNT') && isNaN(Number(v)))
      errors[f.key] = t('forms.fill.number');
    if (f.type === 'AMOUNT' && Number(v) < 0)
      errors[f.key] = t('forms.fill.negative');
  }
  return errors;
}

export default function FormFiller({
  fields,
  values,
  onChange,
  errors = {},
  readOnly = false
}: {
  fields: FormField[];
  values: FormValues;
  onChange: (next: FormValues) => void;
  errors?: Record<string, string>;
  /** the builder's preview: inputs work but nothing is uploaded */
  readOnly?: boolean;
}) {
  const set = (key: string, v: any) => onChange({ ...values, [key]: v });
  return (
    // each field in its own box: NextUI's outside labels otherwise sit on the input above
    <div className="flex flex-col gap-6">
      {fields.map((f) => (
        <div key={f.key}>
          <FieldInput
            field={f}
            value={values[f.key]}
            onChange={(v) => set(f.key, v)}
            error={errors[f.key]}
            readOnly={readOnly}
          />
        </div>
      ))}
    </div>
  );
}

function FieldInput({
  field: f,
  value,
  onChange,
  error,
  readOnly
}: {
  field: FormField;
  value: any;
  onChange: (v: any) => void;
  error?: string;
  readOnly: boolean;
}) {
  const { t } = useI18n();
  const common = {
    label: f.label,
    labelPlacement: 'outside' as const,
    isRequired: !!f.required,
    description: f.help,
    isInvalid: !!error,
    errorMessage: error,
    validationBehavior: 'aria' as const
  };
  switch (f.type) {
    case 'TEXTAREA':
      return (
        <Textarea
          {...common}
          placeholder=" "
          minRows={3}
          maxLength={4000}
          value={value ?? ''}
          onValueChange={onChange}
        />
      );
    case 'NUMBER':
    case 'AMOUNT':
      return (
        <Input
          {...common}
          type="number"
          inputMode="decimal"
          placeholder="0"
          min={f.type === 'AMOUNT' ? 0 : undefined}
          step="any"
          value={value ?? ''}
          onValueChange={onChange}
          endContent={
            f.type === 'AMOUNT' ? (
              <span className="text-sm text-muted-foreground">
                {f.currency || 'USD'}
              </span>
            ) : undefined
          }
        />
      );
    case 'DATE':
      return (
        <Input
          {...common}
          type="date"
          placeholder=" "
          value={value ?? ''}
          onValueChange={onChange}
        />
      );
    case 'TIME':
      return (
        <Input
          {...common}
          type="time"
          placeholder=" "
          value={
            typeof value === 'string'
              ? value.slice(0, 5)
              : value && typeof value === 'object' && 'hour' in value
              ? `${String(value.hour).padStart(2, '0')}:${String(
                  value.minute ?? 0
                ).padStart(2, '0')}`
              : ''
          }
          onValueChange={onChange}
        />
      );
    case 'DATE_RANGE': {
      const v = value || {};
      const noteId = `${f.key}-range-note`;
      return (
        <fieldset aria-describedby={error || f.help ? noteId : undefined}>
          <legend className="mb-1.5 text-sm font-medium text-foreground">
            {f.label}
            <RequiredMark show={!!f.required} />
          </legend>
          <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
            <Input
              type="date"
              aria-label={`${f.label}: ${t('forms.fill.from')}`}
              label={t('forms.fill.from')}
              labelPlacement="outside"
              placeholder=" "
              value={v.from ?? ''}
              onValueChange={(x) => onChange({ ...v, from: x })}
              isInvalid={!!error}
            />
            <Input
              type="date"
              aria-label={`${f.label}: ${t('forms.fill.to')}`}
              label={t('forms.fill.to')}
              labelPlacement="outside"
              placeholder=" "
              min={v.from || undefined}
              value={v.to ?? ''}
              onValueChange={(x) => onChange({ ...v, to: x })}
              isInvalid={!!error}
            />
          </div>
          <FieldNote id={noteId} error={error} help={f.help} />
        </fieldset>
      );
    }
    case 'SELECT':
      return (
        <Select
          {...common}
          placeholder={t('forms.fill.choose')}
          selectedKeys={
            value !== undefined && value !== null && value !== ''
              ? [String(value)]
              : []
          }
          onSelectionChange={(k) => onChange(Array.from(k)[0] ?? '')}
        >
          {(f.options ?? []).map((o) => (
            <SelectItem key={optionValue(o)}>{optionLabel(o)}</SelectItem>
          ))}
        </Select>
      );
    case 'YES_NO':
      // Yes / No radios: "no" is a real answer, and a required field shows its error until one is chosen
      return (
        <RadioGroup
          label={f.label}
          isRequired={!!f.required}
          description={f.help}
          isInvalid={!!error}
          errorMessage={error}
          validationBehavior="aria"
          orientation="horizontal"
          value={value === true ? 'yes' : value === false ? 'no' : ''}
          onValueChange={(k) => onChange(k === 'yes')}
          classNames={{
            label: 'text-sm font-medium text-foreground',
            wrapper: 'gap-6'
          }}
        >
          <Radio value="yes">{t('forms.fill.yes')}</Radio>
          <Radio value="no">{t('forms.fill.no')}</Radio>
        </RadioGroup>
      );
    case 'FILE':
      return (
        <FileField
          field={f}
          value={value}
          onChange={onChange}
          error={error}
          readOnly={readOnly}
        />
      );
    default:
      return (
        <Input
          {...common}
          placeholder=" "
          maxLength={500}
          value={value ?? ''}
          onValueChange={onChange}
        />
      );
  }
}

/** Help text or error under a group, linked with aria-describedby by the caller. */
function FieldNote({
  id,
  error,
  help
}: {
  id: string;
  error?: string;
  help?: string;
}) {
  if (!error && !help) return null;
  return error ? (
    <p
      id={id}
      className="mt-1.5 flex items-start gap-1 text-xs font-medium text-danger-text"
    >
      <Danger
        size={14}
        color="currentColor"
        aria-hidden
        className="mt-px shrink-0"
      />
      <span>{error}</span>
    </p>
  ) : (
    <p id={id} className="mt-1.5 text-xs text-muted-foreground">
      {help}
    </p>
  );
}

function RequiredMark({ show }: { show: boolean }) {
  const { t } = useI18n();
  if (!show) return null;
  return (
    <>
      <span aria-hidden className="ml-0.5 text-red-600 dark:text-red-400">
        *
      </span>
      <span className="sr-only"> ({t('ui.required')})</span>
    </>
  );
}

function FileField({
  field: f,
  value,
  onChange,
  error,
  readOnly
}: {
  field: FormField;
  value: any;
  onChange: (v: any) => void;
  error?: string;
  readOnly: boolean;
}) {
  const { t } = useI18n();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const uid = useId();
  const labelId = `${uid}-label`;
  const textId = `${uid}-text`;
  const noteId = `${uid}-note`;
  const pick = async (file?: File) => {
    if (!file || readOnly) return;
    if (file.size > 10 * 1024 * 1024)
      return toast.error(t('forms.fill.fileSize'));
    setBusy(true);
    try {
      const { filename } = await uploadFile(file);
      onChange(buildFileUrl(filename));
    } catch {
      toast.error(t('forms.fill.uploadFailed'));
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = '';
    }
  };
  const name = value
    ? decodeURIComponent(String(value).split('/').pop() || '')
    : '';
  return (
    <div>
      <p id={labelId} className="mb-1.5 text-sm font-medium text-foreground">
        {f.label}
        <RequiredMark show={!!f.required} />
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy || readOnly}
          onClick={() => ref.current?.click()}
          aria-labelledby={`${labelId} ${textId}`}
          aria-describedby={error || f.help ? noteId : undefined}
          aria-invalid={error ? true : undefined}
          className={`inline-flex min-h-10 items-center gap-2 rounded-lg border border-dashed px-4 py-2 text-sm text-secondary-fg transition-colors duration-150 hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:opacity-60 ${
            error ? 'border-red-500' : 'border-input'
          }`}
        >
          {value ? (
            <TickCircle
              size={18}
              color="currentColor"
              variant="Bold"
              className="text-success-text"
              aria-hidden
            />
          ) : (
            <DocumentUpload size={18} color="currentColor" aria-hidden />
          )}
          <span id={textId}>
            {busy
              ? t('forms.fill.uploading')
              : value
              ? t('forms.fill.replaceFile')
              : t('forms.fill.uploadFile')}
          </span>
        </button>
        {value && (
          <>
            <span className="min-w-0 max-w-full break-all text-sm text-secondary-fg sm:max-w-[260px]">
              {name}
            </span>
            <IconButton
              label={`${t('forms.fill.removeFile')}: ${name}`}
              variant="danger"
              icon={<Trash size={18} color="currentColor" />}
              onClick={() => onChange('')}
            />
          </>
        )}
        <input
          ref={ref}
          type="file"
          hidden
          tabIndex={-1}
          onChange={(e) => pick(e.target.files?.[0])}
        />
      </div>
      <FieldNote id={noteId} error={error} help={f.help} />
    </div>
  );
}
