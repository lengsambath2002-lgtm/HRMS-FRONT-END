'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Input, Textarea } from '@nextui-org/react';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import toast from 'react-hot-toast';
import { NotificationBing } from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  CompanyRules,
  getRulesWithContext,
  RuleArea,
  runAttendanceReminders,
  saveRules
} from '@/features/policies/api/rules';
import { confirmAction } from '@/components/ui/confirm';
import PolicyDocument from '@/features/policies/components/PolicyDocument';
import {
  policyContextOf,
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
  const [reminding, setReminding] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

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
    // the rules and the settings this section quotes, in one call
    setLoadError(null);
    getRulesWithContext()
      .then((res) => {
        apply(res.data.payload);
        setCtx(policyContextOf(res.data.payload.context, area));
      })
      .catch((e) => {
        const msg = errorMessage(e);
        setLoadError(msg);
        toast.error(msg);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area, attempt]);

  const draft = useMemo(() => {
    const r: Record<string, any> = { ...(rules?.[area] || {}) };
    FIELDS[area].forEach((f) => {
      const v = Number(values[f.key]);
      if (values[f.key] !== '' && !Number.isNaN(v)) r[f.key] = v;
    });
    r.notes = notes;
    return r;
  }, [rules, area, values, notes]);

  if (!rules && loadError)
    return (
      <ErrorState
        message={loadError}
        onRetry={() => setAttempt((n) => n + 1)}
      />
    );
  // while loading: the fields on the left, the policy text on the right
  if (!rules)
    return (
      <div className="grid gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <FormSkeleton fields={4} />
        <div className="space-y-4 rounded-2xl border border-border bg-background p-6">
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

  // send the check-in / check-out reminders that are due right now (each goes out at most once a day)
  const remindNow = async () => {
    if (
      !(await confirmAction(t('rp.remindConfirm'), {
        title: t('rp.remindNow'),
        confirmLabel: t('rp.remindSend'),
        danger: false
      }))
    )
      return;
    setReminding(true);
    try {
      const res: any = await runAttendanceReminders();
      const sent = Number(res?.data?.payload?.sent ?? 0);
      if (sent > 0) toast.success(t('rp.remindSent', { n: sent }));
      else toast(t('rp.remindNone'));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setReminding(false);
    }
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">{t(`rp.intro.${area}`)}</p>
        {FIELDS[area].map((f) => {
          const lim = rules.limits[`${area}.${f.key}`];
          // the rates only matter while late / missed check-ins are counted
          if (f.penalty && values.penaltyMode === '0') return null;
          if (f.unit === 'mode')
            return (
              <div key={f.key} className="rounded-2xl border border-border p-4">
                <p className="text-sm font-medium text-foreground">
                  {t(`rp.field.${f.key}`)}
                </p>
                <p className="mb-2 text-xs text-muted-foreground">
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
                      className="flex min-h-10 cursor-pointer items-start gap-3 rounded-lg p-2 text-sm transition-colors duration-150 hover:bg-gray-50 has-[:checked]:bg-primary-soft dark:hover:bg-white/5"
                    >
                      <input
                        type="radio"
                        name={f.key}
                        value={m}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                        checked={values[f.key] === m}
                        disabled={!canEdit}
                        onChange={() =>
                          setValues((x) => ({ ...x, [f.key]: m }))
                        }
                      />
                      <span>
                        <span className="font-medium text-foreground">
                          {t(`rp.penaltyMode.${m}`)}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {t(`rp.penaltyModeHint.${m}`)}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
                {values[f.key] === '2' && (
                  <p className="mt-2 rounded-lg bg-warning-soft p-2 text-xs text-warning-text">
                    {t('rp.penaltyDeductCaution')}
                  </p>
                )}
              </div>
            );
          return (
            <div key={f.key} className="rounded-2xl border border-border p-4">
              <p className="text-sm font-medium text-foreground">
                {t(`rp.field.${f.key}`)}
              </p>
              <p className="mb-2 text-xs text-muted-foreground">
                {t(`rp.fieldHint.${f.key}`)}
              </p>
              <Input
                type="number"
                variant="bordered"
                aria-label={t(`rp.field.${f.key}`)}
                value={values[f.key] ?? ''}
                onValueChange={(v) => setValues((x) => ({ ...x, [f.key]: v }))}
                min={lim?.min}
                max={lim?.max}
                step={f.unit === 'hours' ? 0.5 : f.unit === 'days' ? 0.25 : 1}
                isDisabled={!canEdit}
                endContent={
                  <span className="text-xs text-muted-foreground">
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
              {f.key === 'remindCheckOutMinutes' && canEdit && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <Button
                    type="button"
                    variant="secondary"
                    loading={reminding}
                    onClick={remindNow}
                  >
                    {!reminding && (
                      <NotificationBing
                        size={18}
                        color="currentColor"
                        aria-hidden
                      />
                    )}
                    {t('rp.remindNow')}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {t('rp.remindNowHint')}
                  </span>
                </div>
              )}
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
          labelPlacement="outside"
          isDisabled={!canEdit}
          description={t('rp.notesHint')}
        />
        <div className="flex flex-wrap items-center justify-end gap-2">
          {canEdit && (
            <Button
              type="button"
              loading={saving}
              disabled={!dirty}
              onClick={save}
            >
              {t('rp.save')}
            </Button>
          )}
        </div>
        {area === 'overtime' && (
          <p className="text-xs text-muted-foreground">{t('rp.lawFixed')}</p>
        )}
      </div>
      <div className="min-w-0 rounded-2xl bg-gray-50 p-4 dark:bg-white/5">
        <p className="mb-3 text-center text-xs font-medium text-muted-foreground">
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
