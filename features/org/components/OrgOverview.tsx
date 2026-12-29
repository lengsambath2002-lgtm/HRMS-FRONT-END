'use client';
import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/features/employees/api/management';
import {
  Assignment,
  data,
  orgSummary,
  OrgSummary,
  pretty,
  recentAssignments,
  UNIT_ACCENT,
  UNIT_RANK,
  UnitType
} from '@/features/org/api/org';
import {
  EmptyState,
  PersonAvatar,
  StatCard,
  UnitTypeIcon
} from '@/features/org/components/common';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { PanelSkeleton, StatCardsSkeleton } from '@/components/ui/skeletons';

type T = (key: string, vars?: Record<string, string | number>) => string;

/** First key that has a translation, else the prettified code. */
const label = (t: T, keys: string[], code: string) => {
  for (const k of keys) {
    const v = t(k);
    if (v !== k) return v;
  }
  return pretty(code);
};

const describe = (c: OrgSummary['recentChanges'][number], t: T) => {
  let d: any = null;
  try {
    d = c.detail ? JSON.parse(c.detail) : null;
  } catch {
    d = null;
  }
  const name = d?.name || d?.title || d?.change?.name || '';
  const entity = label(t, [`org.entity.${c.entityType}`], c.entityType);
  const action = label(
    t,
    [`org.action.${c.action}`, `org.change.${c.action}`],
    c.action
  ).toLowerCase();
  return `${entity} ${action}${name ? `: ${name}` : ''}`;
};

/** Organization dashboard: headcount, structure health and the latest changes. */
export default function OrgOverview({ goTo }: { goTo: (tab: string) => void }) {
  const { t } = useI18n();
  const [summary, setSummary] = useState<OrgSummary | null>(null);
  const [moves, setMoves] = useState<Assignment[]>([]);

  useEffect(() => {
    Promise.all([orgSummary(), recentAssignments(8)])
      .then(([s, r]) => {
        setSummary(data(s));
        setMoves(data<Assignment[]>(r) || []);
      })
      .catch((e) =>
        toast.error(errorMessage(e, t('empxOrg.loadOverviewFailed')))
      );
    // load once; the language only changes the error text
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!summary) {
    return (
      <div className="space-y-4">
        <StatCardsSkeleton
          count={6}
          className="grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6"
        />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <PanelSkeleton rows={4} />
          <PanelSkeleton rows={4} />
          <PanelSkeleton rows={4} />
        </div>
      </div>
    );
  }
  const maxType = Math.max(1, ...Object.values(summary.unitsByType));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label={t('org.employees')}
          value={summary.employees}
          onClick={() => goTo('structure')}
        />
        <StatCard
          label={t('org.notInUnit')}
          value={summary.unassigned}
          tone={summary.unassigned ? 'warn' : 'default'}
          hint={t('org.dragIn')}
          onClick={() => goTo('structure')}
        />
        <StatCard
          label={t('org.noApprover')}
          value={summary.withoutManager}
          tone={summary.withoutManager ? 'warn' : 'default'}
          hint={t('org.setHeads')}
          onClick={() => goTo('reporting')}
        />
        <StatCard
          label={t('org.units')}
          value={summary.units}
          hint={t('org.withoutHead', { n: summary.unitsWithoutHead })}
          onClick={() => goTo('chart')}
        />
        <StatCard
          label={t('org.positions')}
          value={summary.positions}
          hint={t('org.seats', { n: summary.plannedHeadcount })}
          onClick={() => goTo('jobs')}
        />
        <StatCard
          label={t('org.openSeats')}
          value={summary.vacancies}
          tone={summary.vacancies ? 'warn' : 'default'}
          onClick={() => goTo('jobs')}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <section className="rounded-2xl border border-border bg-background p-4 sm:p-5">
          <h3 className="mb-3 text-base font-semibold text-foreground">
            {t('org.unitsByType')}
          </h3>
          {Object.keys(summary.unitsByType).length === 0 ? (
            <EmptyState title={t('org.noUnits')} />
          ) : (
            <div className="space-y-2.5">
              {Object.entries(summary.unitsByType)
                .sort(
                  ([a], [b]) =>
                    (UNIT_RANK[a as UnitType] ?? 99) -
                    (UNIT_RANK[b as UnitType] ?? 99)
                )
                .map(([type, n]) => (
                  <div key={type} className="flex items-center gap-3">
                    <UnitTypeIcon type={type as UnitType} size={14} boxed />
                    <div className="min-w-0 flex-1">
                      <div className="flex justify-between gap-2 text-sm">
                        <span className="text-secondary-fg">
                          {label(t, [`org.type.${type}`], type)}
                        </span>
                        <span className="font-medium tabular-nums text-foreground">
                          {n}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${(n / maxType) * 100}%`,
                            background:
                              UNIT_ACCENT[type as UnitType] ||
                              'hsl(var(--primary))'
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-background p-4 sm:p-5">
          <h3 className="mb-3 text-base font-semibold text-foreground">
            {t('org.latestMoves')}
          </h3>
          {moves.length === 0 ? (
            <EmptyState title={t('org.noMoves')} />
          ) : (
            <div className="space-y-2.5">
              {moves.map((m) => (
                <div key={m.id} className="flex items-center gap-2.5">
                  <PersonAvatar name={m.userName} size={30} />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm text-foreground">
                      <b className="font-medium">{m.userName}</b>{' '}
                      <span className="text-muted-foreground">
                        {label(
                          t,
                          [`org.change.${m.changeType || 'UPDATE'}`],
                          m.changeType || 'UPDATE'
                        ).toLowerCase()}
                      </span>
                    </p>
                    <p className="break-words text-xs text-muted-foreground">
                      {[m.positionTitle, m.unitName]
                        .filter(Boolean)
                        .join(' · ') || t('org.noUnit')}{' '}
                      · {m.startDate}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-background p-4 sm:p-5">
          <h3 className="mb-3 text-base font-semibold text-foreground">
            {t('org.changeLog')}
          </h3>
          {summary.recentChanges.length === 0 ? (
            <EmptyState title={t('org.nothingChanged')} />
          ) : (
            <ol className="space-y-2">
              {summary.recentChanges.map((c) => (
                <li key={c.id} className="flex gap-2 text-sm">
                  <span
                    aria-hidden
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                  />
                  <div className="min-w-0">
                    <p className="break-words text-secondary-fg">
                      {describe(c, t)}
                    </p>
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {new Date(c.createdAt).toLocaleString()}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
