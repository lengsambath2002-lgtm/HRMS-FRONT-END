'use client';
import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Input } from '@nextui-org/react';
import { Book1, Edit2, Printer, SearchNormal1 } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import { listPolicies, Policy } from '@/features/policies/api/policies';
import {
  getRules,
  getRulesWithContext,
  RuleArea
} from '@/features/policies/api/rules';
import {
  policyContextOf,
  policyMarkdown
} from '@/features/policies/components/policyText';
import PolicyDocument from '@/features/policies/components/PolicyDocument';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading, SkeletonLines } from '@/components/ui/skeletons';

/** Company policies for everyone: the published ones as documents, grouped by category. */
export default function PoliciesPage() {
  return (
    <Suspense
      fallback={
        <div className="px-5 py-5">
          <PoliciesSkeleton />
        </div>
      }
    >
      <Policies />
    </Suspense>
  );
}

/** While loading: the policy list on the left, a document on the right. */
function PoliciesSkeleton() {
  return (
    <Loading className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
      <div className="space-y-3">
        <Skeleton className="h-8 w-full rounded-xl" />
        <Skeleton className="h-3 w-24" />
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12 w-full rounded-xl" />
        ))}
      </div>
      <div className="mx-auto w-full max-w-3xl space-y-4 rounded-2xl border border-gray-100 bg-white p-6 dark:border-gray-800 dark:bg-gray-900">
        <Skeleton className="h-7 w-1/2" />
        <Skeleton className="h-4 w-1/3" />
        <SkeletonLines lines={8} />
      </div>
    </Loading>
  );
}

/** A policy shown on this page: the leave/overtime/attendance rules (id = area) or one HR wrote (numeric id). */
type Doc = Omit<Policy, 'id'> & { id: number | string };
const AREAS: RuleArea[] = ['leave', 'overtime', 'attendance'];

function Policies() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const [items, setItems] = useState<Doc[] | null>(null);
  const [canManage, setCanManage] = useState(false);
  const [q, setQ] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      let own: Doc[] = [];
      let manager = false;
      try {
        const r = await listPolicies();
        own = (r.data.payload.policies as Policy[]).filter(
          (p) => p.status === 'PUBLISHED'
        );
        manager = !!r.data.payload.canManage;
        setCanManage(manager);
      } catch {
        /* none */
      }
      // the company's leave, overtime and attendance rules, written out as documents
      const builtIn: Doc[] = [];
      try {
        // Leave types, overtime limits, schedules and check-in places are settings only
        // HR can read: for them the rules come with that context in one call; for everyone
        // else those sections are left out without asking.
        const rules: any = manager
          ? (await getRulesWithContext()).data.payload
          : (await getRules()).data.payload;
        const ctxs = AREAS.map((a) =>
          manager ? policyContextOf(rules.context, a) : {}
        );
        AREAS.forEach((a, i) =>
          builtIn.push({
            id: a,
            title: t(`rp.title.${a}`),
            category: t('rp.group'),
            summary: t(`rp.summary.${a}`),
            content: policyMarkdown(a, rules[a], ctxs[i], t),
            status: 'PUBLISHED',
            effectiveDate: null,
            version: 0,
            publishedAt: null,
            updatedAt: rules[a].updatedAt || null,
            updatedBy: rules[a].updatedBy || null
          })
        );
      } catch {
        /* rules not available: show only the written policies */
      }
      if (alive) setItems([...builtIn, ...own]);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (items || []).filter(
      (p) =>
        !s ||
        [p.title, p.category, p.summary, p.content].some(
          (v) => v?.toLowerCase().includes(s)
        )
    );
  }, [items, q]);
  const groups = useMemo(() => {
    const m = new Map<string, Doc[]>();
    shown.forEach((p) => {
      const g = p.category?.trim() || t('pol.general');
      m.set(g, [...(m.get(g) || []), p]);
    });
    return Array.from(m.entries());
  }, [shown, t]);

  const id = params.get('id');
  const current = (items || []).find((p) => String(p.id) === id) || shown[0];
  const open = (p: Doc) => router.replace(`?id=${p.id}`, { scroll: false });

  return (
    <div className="h-full overflow-y-auto px-5 py-5">
      <div className="print:hidden">
        <PageHeader
          icon={<Book1 size="24" variant="Bold" color="#4F46E5" />}
          title={t('pol.pageTitle')}
          subtitle={t('pol.pageSubtitle')}
        />
      </div>
      {!items ? (
        <PoliciesSkeleton />
      ) : !items.length ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-gray-200 bg-white py-16 text-center dark:border-gray-700 dark:bg-gray-900">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50">
            <Book1 size={24} color="#4F46E5" variant="Bold" />
          </span>
          <p className="font-medium text-gray-800 dark:text-gray-100">
            {t('pol.noneYet')}
          </p>
          {canManage && (
            <Button
              as={Link}
              href="/admin/snp?tab=policies"
              size="sm"
              color="primary"
              className="bg-indigo-600"
            >
              {t('pol.writeFirst')}
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="space-y-4 print:hidden">
            <Input
              size="sm"
              placeholder={t('pol.search')}
              value={q}
              onValueChange={setQ}
              startContent={<SearchNormal1 size={14} color="currentColor" />}
            />
            {groups.map(([g, list]) => (
              <div key={g}>
                <p className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                  {g}
                </p>
                {list.map((p) => {
                  const on = current?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => open(p)}
                      className={`block w-full rounded-xl px-3 py-2 text-left transition ${
                        on
                          ? 'bg-white shadow-sm ring-1 ring-indigo-200 dark:bg-gray-900'
                          : 'hover:bg-gray-100/80 dark:hover:bg-gray-900/60'
                      }`}
                    >
                      <span
                        className={`block text-sm ${
                          on
                            ? 'font-semibold text-gray-900 dark:text-white'
                            : 'text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        {p.title}
                      </span>
                      {p.summary && (
                        <span className="line-clamp-1 text-[11px] text-gray-500">
                          {p.summary}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
            {!shown.length && (
              <p className="px-2 text-sm text-gray-400">{t('pol.noMatch')}</p>
            )}
          </aside>
          <div>
            {current && (
              <>
                <div className="mx-auto mb-3 flex max-w-3xl justify-end gap-2 print:hidden">
                  {canManage && (
                    <Button
                      as={Link}
                      href="/admin/snp?tab=policies"
                      size="sm"
                      variant="flat"
                      startContent={<Edit2 size={14} color="currentColor" />}
                    >
                      {t('pol.manage')}
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="flat"
                    startContent={<Printer size={14} color="currentColor" />}
                    onPress={() => window.print()}
                  >
                    {t('pol.print')}
                  </Button>
                </div>
                <PolicyDocument policy={current as Policy} />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
