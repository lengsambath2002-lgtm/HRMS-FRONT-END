'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Button, Input, Textarea } from '@nextui-org/react';
import toast from 'react-hot-toast';
import {
  CompanyInfo as Info,
  errorMessage,
  getCompanyInfo,
  saveCompanyInfo
} from '@/features/employees/api/management';
import { toLogoDataUrl } from '@/features/settings/components/CompanyBranding';
import { FormSkeleton } from '@/components/ui/skeletons';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';

const FIELDS = [
  'name',
  'taxId',
  'phone',
  'email',
  'address',
  'hrContactName',
  'hrContactTitle',
  'hrContactPhone',
  'hrContactEmail',
  'seal'
] as const;
type Field = (typeof FIELDS)[number];
type Form = Record<Field, string>;

const toForm = (i: Info): Form =>
  FIELDS.reduce(
    (f, k) => ({ ...f, [k]: (i[k] as string | null | undefined) || '' }),
    {} as Form
  );

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE = /^[0-9+()\-\s]{6,40}$/;

/**
 * Settings > Company: the company's own details that HR keeps up to date (name, tax ID, contacts,
 * HR contact for employees, seal) and its plan, read-only. Always the signed-in HR's own company.
 */
export default function CompanyInfo() {
  const { t, lang } = useI18n();
  const [info, setInfo] = useState<Info | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const sealRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getCompanyInfo()
      .then((r) => {
        setInfo(r.data.payload);
        setForm(toForm(r.data.payload));
      })
      .catch((e) => toast.error(errorMessage(e, t('companyInfo.loadFailed'))));
  }, [t]);

  if (!info || !form) return <FormSkeleton fields={6} />;

  const set = (k: Field) => (v: string) => setForm({ ...form, [k]: v });
  const errors: Partial<Record<Field, string>> = {};
  if (!form.name.trim()) errors.name = t('companyInfo.required');
  if (!form.taxId.trim()) errors.taxId = t('companyInfo.required');
  (['email', 'hrContactEmail'] as Field[]).forEach((k) => {
    if (form[k].trim() && !EMAIL.test(form[k].trim()))
      errors[k] = t('companyInfo.badEmail');
  });
  (['phone', 'hrContactPhone'] as Field[]).forEach((k) => {
    if (form[k].trim() && !PHONE.test(form[k].trim()))
      errors[k] = t('companyInfo.badPhone');
  });
  const original = toForm(info);
  const changed = FIELDS.some((k) => form[k].trim() !== original[k].trim());

  const save = async () => {
    setTried(true);
    if (Object.keys(errors).length) return;
    setSaving(true);
    try {
      // only what changed, so a field HR did not touch is never rewritten
      const body: Partial<Info> = {};
      FIELDS.forEach((k) => {
        if (form[k].trim() !== original[k].trim())
          (body as any)[k] = form[k].trim();
      });
      const r = await saveCompanyInfo(body);
      setInfo(r.data.payload);
      setForm(toForm(r.data.payload));
      setTried(false);
      toast.success(t('companyInfo.saved'));
    } catch (e) {
      toast.error(errorMessage(e, t('companyInfo.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const field = (
    k: Field,
    opts: { required?: boolean; type?: string; placeholder?: string } = {}
  ) => (
    <Input
      label={t(`companyInfo.${k}`)}
      labelPlacement="outside"
      placeholder={opts.placeholder || ' '}
      type={opts.type || 'text'}
      isRequired={opts.required}
      value={form[k]}
      onValueChange={set(k)}
      isInvalid={tried && !!errors[k]}
      errorMessage={errors[k]}
      validationBehavior="aria"
    />
  );

  const day = (d?: string | null) =>
    d
      ? formatDate(new Date(d.slice(0, 10) + 'T00:00:00'), lang, {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        })
      : '';

  return (
    <div className="space-y-8">
      {/* plan: set by E-HRMS, HR only sees it */}
      <section className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm dark:border-white/10 dark:bg-white/5">
        <p className="font-medium">
          {t('companyInfo.planLine', {
            plan: info.plan
              ? t(`plat.plan.name.${info.plan}`)
              : t('companyInfo.noPlan')
          })}
          <span className="font-normal text-gray-600 dark:text-gray-300">
            {' · '}
            {info.employeeLimit
              ? t('plat.plan.used', {
                  n: info.activeEmployeeCount ?? 0,
                  max: info.employeeLimit
                })
              : t('plat.plan.usedNoLimit', {
                  n: info.activeEmployeeCount ?? 0
                })}
            {info.plan === 'TRIAL' &&
              info.trialEndsAt &&
              ` · ${t('plat.plan.trialEnds')}: ${day(info.trialEndsAt)}`}
          </span>
        </p>
        <p className="mt-0.5 text-xs text-gray-500">
          {t('companyInfo.planHelp', { code: info.code })}
        </p>
      </section>

      <section>
        <h3 className="mb-4 font-semibold">{t('companyInfo.title')}</h3>
        <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">
          <div className="md:col-span-2">
            {field('name', { required: true })}
          </div>
          {field('taxId', { required: true, placeholder: '000-00-00000' })}
          {field('phone', { type: 'tel', placeholder: '+855 12 345 678' })}
          {field('email', { type: 'email' })}
          {field('address', {
            placeholder: t('companyInfo.addressPlaceholder')
          })}
        </div>
        <p className="mt-3 text-xs text-gray-500">{t('companyInfo.taxHelp')}</p>
      </section>

      <section>
        <h3 className="font-semibold">{t('companyInfo.hrTitle')}</h3>
        <p className="mb-4 text-xs text-gray-500">{t('companyInfo.hrHelp')}</p>
        <div className="grid gap-x-4 gap-y-6 md:grid-cols-2">
          {field('hrContactName')}
          {field('hrContactTitle')}
          {field('hrContactPhone', {
            type: 'tel',
            placeholder: '+855 12 345 678'
          })}
          {field('hrContactEmail', { type: 'email' })}
        </div>
      </section>

      <section>
        <h3 className="font-semibold">{t('companyInfo.seal')}</h3>
        <p className="mb-3 text-xs text-gray-500">
          {t('companyInfo.sealHelp')}
        </p>
        <div className="flex items-center gap-4">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-gray-300 bg-white p-2">
            {form.seal ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.seal}
                alt={t('companyInfo.seal')}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <span className="text-xs text-gray-400">
                {t('companyInfo.none')}
              </span>
            )}
          </div>
          <input
            ref={sealRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file) return;
              try {
                set('seal')(await toLogoDataUrl(file, 480));
              } catch (err: any) {
                toast.error(err.message);
              }
            }}
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="bordered"
              onPress={() => sealRef.current?.click()}
            >
              {form.seal ? t('companyInfo.replace') : t('companyInfo.upload')}
            </Button>
            {form.seal && (
              <Button
                size="sm"
                variant="bordered"
                color="danger"
                onPress={() => set('seal')('')}
              >
                {t('companyInfo.remove')}
              </Button>
            )}
          </div>
        </div>
      </section>

      <div className="flex items-center gap-3">
        <Button
          color="primary"
          isDisabled={!changed}
          isLoading={saving}
          onPress={save}
        >
          {t('companyInfo.save')}
        </Button>
        {changed && (
          <Button variant="light" onPress={() => setForm(original)}>
            {t('companyInfo.discard')}
          </Button>
        )}
      </div>
    </div>
  );
}
