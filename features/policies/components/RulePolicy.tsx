'use client';
import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button, Input, Textarea } from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Eye } from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  CompanyRules,
  getRules,
  RuleArea,
  saveRules
} from '@/features/policies/api/rules';
import PolicyDocument from '@/features/policies/components/PolicyDocument';
import {
  loadPolicyContext,
  policyMarkdown,
  PolicyContext
} from '@/features/policies/components/policyText';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Skeleton } from '@/components/ui/skeleton';
import { FormSkeleton, SkeletonLines } from '@/components/ui/skeletons';

/** The number rules HR can change for each area, in the order they appear. */
const FIELDS: Record<
  RuleArea,
  { key: string; unit: string; penalty?: boolean }[]
> = {
  leave: [
    { key: 'sickMinDays', unit: 'days' },
    { key: 'specialMaxDays', unit: 'days' },
    { key: 'advanceDays', unit: 'days' }
  ],
  overtime: [
    { key: 'minHours', unit: 'hours' },
    { key: 'weekdayNormalMaxHours', unit: 'hours' },
    { key: 'weekdayExceptionalMaxHours', unit: 'hours' }
  ],
  attendance: [
    { key: 'duplicateSeconds', unit: 'seconds' },
    { key: 'gpsAllowanceMeters', unit: 'meters' },
    { key: 'remindCheckInMinutes', unit: 'minutes' },
    { key: 'remindCheckOutMinutes', unit: 'minutes' },
    // late arrivals and missed check-ins / check-outs
    { key: 'penaltyMode', unit: 'mode' },
    { key: 'lateGraceMinutes', unit: 'minutes', penalty: true },
    { key: 'lateMinorCount', unit: 'times', penalty: true },
    { key: 'lateMinorDays', unit: 'days', penalty: true },
    { key: 'lateMidCount', unit: 'times', penalty: true },
    { key: 'lateMidDays', unit: 'days', penalty: true },
    { key: 'lateMajorDays', unit: 'days', penalty: true },
    { key: 'missInDays', unit: 'days', penalty: true },
    { key: 'missOutDays', unit: 'days', penalty: true },
    { key: 'missBothDays', unit: 'days', penalty: true }
  ]
};

/** penaltyMode values (as saved by the server) */
const PENALTY_MODES = ['0', '1', '2'] as const;

/**
 * Settings → Leave / Overtime / Attendance → Policy: change the area's rules and write notes; the right side shows
 * the policy document every employee reads under My workspace → Policies.
 */
export default function RulePolicy({ area }: { area: RuleArea }) {
  const { t } = useI18n();
  const [rules, setRules] = useState<CompanyRules | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [ctx, setCtx] = useState<PolicyContext>({});
  const [saving, setSaving] = useState(false);

  const apply = (r: CompanyRules) => {
    setRules(r);
    setValues(
      Object.fromEntries(
        FIELDS[area].map((f) => [f.key, String(r[area][f.key])])
      )
    );
    setNotes(r[area].notes || '');
  };
  useEffect(() => {
    getRules()
      .then((res) => apply(res.data.payload))
      .catch((e) => toast.error(errorMessage(e)));
    loadPolicyContext(area).then(setCtx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area]);

  const draft = useMemo(() => {
    const r: Record<string, any> = { ...(rules?.[area] || {}) };
    FIELDS[area].forEach((f) => {
      const v = Number(values[f.key]);
      if (values[f.key] !== '' && !Number.isNaN(v)) r[f.key] = v;
    });
    r.notes = notes;
    return r;
  }, [rules, area, values, notes]);

  // while loading: the fields on the left, the policy text on the right
  if (!rules)
    return (
      <div className="grid gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <FormSkeleton fields={4} />
        <div className="space-y-4 rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
          <Skeleton className="h-6 w-1/2" />
          <SkeletonLines lines={8} />
        </div>
      </div>
    );
  const canEdit = rules.canManage[area];
  const dirty =
    FIELDS[area].some((f) => String(rules[area][f.key]) !== values[f.key]) ||
    (rules[area].notes || '') !== notes;

  const save = async () => {
    setSaving(true);
    try {
      const body: Record<string, number | string> = { notes };
      for (const f of FIELDS[area]) {
        const v = Number(values[f.key]);
        if (values[f.key] === '' || Number.isNaN(v)) {
          toast.error(t('rp.enterNumber'));
          setSaving(false);
          return;
        }
        body[f.key] = v;
      }
      const res = await saveRules(area, body);
      apply(res.data.payload);
      toast.success(t('rp.saved'));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div className="space-y-4">
        <p className="text-sm text-gray-500">{t(`rp.intro.${area}`)}</p>
        {FIELDS[area].map((f) => {
          const lim = rules.limits[`${area}.${f.key}`];
          // the rates only matter while late / missed check-ins are counted
          if (f.penalty && values.penaltyMode === '0') return null;
          if (f.unit === 'mode')
            return (
              <div
                key={f.key}
                className="rounded-xl border border-gray-100 p-3 dark:border-gray-800"
              >
                <p className="text-sm font-medium text-gray-800 dark:text-gray-100">
                  {t(`rp.field.${f.key}`)}
                </p>
                <p className="mb-2 text-xs text-gray-500">
                  {t(`rp.fieldHint.${f.key}`)}
                </p>
                <div
                  role="radiogroup"
                  aria-label={t(`rp.field.${f.key}`)}
                  className="space-y-1.5"
                >
                  {PENALTY_MODES.map((m) => (
                    <label
                      key={m}
                      className="flex cursor-pointer items-start gap-2 rounded-lg p-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-900"
                    >
                      <input
                        type="radio"
                        name={f.key}
                        value={m}
                        className="mt-1"
                        checked={values[f.key] === m}
                        disabled={!canEdit}
                        onChange={() =>
                          setValues((x) => ({ ...x, [f.key]: m }))
                        }
                      />
                      <span>
                        <span className="font-medium text-gray-800 dark:text-gray-100">
                          {t(`rp.penaltyMode.${m}`)}
                        </span>
                        <span className="block text-xs text-gray-500">
                          {t(`rp.penaltyModeHint.${m}`)}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
                {values[f.key] === '2' && (
                  <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                    {t('rp.penaltyDeductCaution')}
                  </p>
                )}
              </div>
            );
          return (
            <div
              key={f.key}
              className="rounded-xl border border-gray-100 p-3 dark:border-gray-800"
            >
              <p className="text-sm font-medium text-gray-800 dark:text-gray-100">
                {t(`rp.field.${f.key}`)}
              </p>
              <p className="mb-2 text-xs text-gray-500">
                {t(`rp.fieldHint.${f.key}`)}
              </p>
              <Input
                type="number"
                size="sm"
                variant="bordered"
                aria-label={t(`rp.field.${f.key}`)}
                value={values[f.key] ?? ''}
                onValueChange={(v) => setValues((x) => ({ ...x, [f.key]: v }))}
                min={lim?.min}
                max={lim?.max}
                step={f.unit === 'hours' ? 0.5 : f.unit === 'days' ? 0.25 : 1}
                isDisabled={!canEdit}
                endContent={
                  <span className="text-xs text-gray-400">
                    {t(`rp.unit.${f.unit}`)}
                  </span>
                }
                description={
                  lim
                    ? t('rp.range', {
                        min: lim.min,
                        max: lim.max,
                        def: lim.default
                      })
                    : undefined
                }
              />
            </div>
          );
        })}
        <Textarea
          label={t('rp.notesLabel')}
          placeholder={t('rp.notesPlaceholder')}
          value={notes}
          onValueChange={setNotes}
          minRows={4}
          variant="bordered"
          isDisabled={!canEdit}
          description={t('rp.notesHint')}
        />
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <Button
              color="primary"
              className="bg-indigo-600"
              isLoading={saving}
              isDisabled={!dirty}
              onPress={save}
            >
              {t('rp.save')}
            </Button>
          )}
          <Button
            as={Link}
            href={`/policies?id=${area}`}
            variant="flat"
            startContent={<Eye size={16} color="currentColor" />}
          >
            {t('pol.viewAsEmployee')}
          </Button>
        </div>
        {area === 'overtime' && (
          <p className="text-xs text-gray-500">{t('rp.lawFixed')}</p>
        )}
      </div>
      <div className="min-w-0 rounded-2xl bg-gray-50 p-4 dark:bg-gray-950">
        <p className="mb-3 text-center text-xs uppercase tracking-wide text-gray-400">
          {t('pol.preview')}
        </p>
        <PolicyDocument
          policy={{
            title: t(`rp.title.${area}`),
            category: t(`rp.category.${area}`),
            summary: t(`rp.summary.${area}`),
            content: policyMarkdown(area, draft as any, ctx, t),
            effectiveDate: null,
            version: 0,
            updatedAt: rules[area].updatedAt || null,
            updatedBy: rules[area].updatedBy || null,
            status: 'PUBLISHED'
          }}
        />
      </div>
    </div>
  );
}
