'use client';
/**
 * Fills in a request form: one input per field, by its type. Also used as the live preview in the form
 * builder (readOnly = nothing is uploaded there). checkValues() is the same required check the server does
 * first, so most mistakes show before sending.
 */
import { useRef, useState } from 'react';
import { Input, Select, SelectItem, Switch, Textarea } from '@nextui-org/react';
import { DocumentUpload, TickCircle } from 'iconsax-react';
import toast from 'react-hot-toast';
import { buildFileUrl, uploadFile } from '@/lib/api/files';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import type { FormField, FormValues } from '@/features/requests/api/forms';

const blank = (v: any) =>
  v === undefined ||
  v === null ||
  (typeof v === 'string' && !v.trim()) ||
  (typeof v === 'object' && !Array.isArray(v) && !v.from && !v.to);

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
      if (f.required) errors[f.key] = t('forms.fill.required');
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
              <span className="text-sm text-gray-500">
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
          value={value ?? ''}
          onValueChange={onChange}
        />
      );
    case 'DATE_RANGE': {
      const v = value || {};
      return (
        <div>
          <p className="mb-1.5 text-sm font-medium text-foreground">
            {f.label}
            {f.required && <span className="text-danger"> *</span>}
          </p>
          <div className="grid grid-cols-2 gap-3">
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
          {(error || f.help) && (
            <p
              className={`mt-1 text-xs ${
                error ? 'text-danger' : 'text-gray-500'
              }`}
            >
              {error || f.help}
            </p>
          )}
        </div>
      );
    }
    case 'SELECT':
      return (
        <Select
          {...common}
          placeholder={t('forms.fill.choose')}
          selectedKeys={value ? [value] : []}
          onSelectionChange={(k) => onChange(Array.from(k)[0] ?? '')}
        >
          {(f.options ?? []).map((o) => (
            <SelectItem key={o}>{o}</SelectItem>
          ))}
        </Select>
      );
    case 'YES_NO':
      return (
        <div>
          <Switch
            isSelected={value === true}
            onValueChange={onChange}
            size="sm"
          >
            {f.label}
            {f.required && <span className="text-danger"> *</span>}
          </Switch>
          {f.help && <p className="mt-1 text-xs text-gray-500">{f.help}</p>}
        </div>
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
      <p className="mb-1.5 text-sm font-medium text-foreground">
        {f.label}
        {f.required && <span className="text-danger"> *</span>}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy || readOnly}
          onClick={() => ref.current?.click()}
          className="inline-flex items-center gap-2 rounded-xl border border-dashed border-gray-300 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-60 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
        >
          {value ? (
            <TickCircle size={18} color="#059669" variant="Bold" />
          ) : (
            <DocumentUpload size={18} color="currentColor" />
          )}
          {busy
            ? t('forms.fill.uploading')
            : value
            ? t('forms.fill.replaceFile')
            : t('forms.fill.uploadFile')}
        </button>
        {value && (
          <>
            <span className="max-w-[220px] truncate text-sm text-gray-600 dark:text-gray-300">
              {name}
            </span>
            <button
              type="button"
              onClick={() => onChange('')}
              className="text-sm text-red-600 hover:underline"
            >
              {t('forms.fill.removeFile')}
            </button>
          </>
        )}
        <input
          ref={ref}
          type="file"
          hidden
          onChange={(e) => pick(e.target.files?.[0])}
        />
      </div>
      {(error || f.help) && (
        <p
          className={`mt-1 text-xs ${error ? 'text-danger' : 'text-gray-500'}`}
        >
          {error || f.help}
        </p>
      )}
    </div>
  );
}
