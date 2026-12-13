'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Add, Book1, Edit2, Eye, Trash } from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  deletePolicy,
  listPolicies,
  Policy
} from '@/features/policies/api/policies';
import PolicyEditor from '@/features/policies/components/PolicyEditor';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { PanelSkeleton } from '@/components/ui/skeletons';

const day = (d?: string | null) =>
  d
    ? new Date(d).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
      })
    : '';

/** Settings → Policies: write, publish and remove the company's policy documents. */
export default function PoliciesManager() {
  const { t } = useI18n();
  const [items, setItems] = useState<Policy[] | null>(null);
  const [editing, setEditing] = useState<Policy | 'new' | null>(null);

  const load = useCallback(() => {
    listPolicies()
      .then((r) => setItems(r.data.payload.policies))
      .catch((e) => {
        setItems([]);
        toast.error(errorMessage(e));
      });
  }, []);
  useEffect(load, [load]);

  const groups = useMemo(() => {
    const m = new Map<string, Policy[]>();
    (items || []).forEach((p) => {
      const g = p.category?.trim() || t('pol.general');
      m.set(g, [...(m.get(g) || []), p]);
    });
    return Array.from(m.entries());
  }, [items, t]);

  const remove = async (p: Policy) => {
    if (!(await confirmAction(t('pol.deleteConfirm', { title: p.title }))))
      return;
    try {
      await deletePolicy(p.id);
      toast.success(t('pol.deleted'));
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto text-sm text-gray-500">{t('pol.manageHint')}</p>
        <Button
          as={Link}
          href="/policies"
          size="sm"
          variant="flat"
          startContent={<Eye size={16} color="currentColor" />}
        >
          {t('pol.viewAsEmployee')}
        </Button>
        <Button
          size="sm"
          color="primary"
          className="bg-indigo-600"
          startContent={<Add size={16} color="currentColor" />}
          onPress={() => setEditing('new')}
        >
          {t('pol.new')}
        </Button>
      </div>

      {!items ? (
        <PanelSkeleton rows={4} />
      ) : !items.length ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-gray-200 py-14 text-center dark:border-gray-700">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50">
            <Book1 size={24} color="#4F46E5" variant="Bold" />
          </span>
          <p className="font-medium text-gray-800 dark:text-gray-100">
            {t('pol.noneTitle')}
          </p>
          <p className="max-w-sm text-sm text-gray-500">{t('pol.noneHint')}</p>
          <Button
            size="sm"
            color="primary"
            className="bg-indigo-600"
            onPress={() => setEditing('new')}
          >
            {t('pol.writeFirst')}
          </Button>
        </div>
      ) : (
        groups.map(([group, list]) => (
          <section key={group}>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
              {group}
            </p>
            <div className="divide-y divide-gray-100 rounded-2xl border border-gray-100 dark:divide-gray-800 dark:border-gray-800">
              {list.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center gap-3 px-4 py-3"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-500/10">
                    <Book1
                      size={18}
                      color="#4F46E5"
                      variant={p.status === 'PUBLISHED' ? 'Bold' : 'Linear'}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium text-gray-900 dark:text-white">
                        {p.title}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          p.status === 'PUBLISHED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {t(`pol.status.${p.status}`)}
                      </span>
                      {p.version > 0 && (
                        <span className="text-[11px] text-gray-400">
                          v{p.version}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-gray-500">
                      {p.summary || t('pol.noSummary')}
                      {p.updatedAt
                        ? ` · ${t('pol.updatedOn', { date: day(p.updatedAt) })}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    {p.status === 'PUBLISHED' && (
                      <Button
                        as={Link}
                        href={`/policies?id=${p.id}`}
                        size="sm"
                        variant="light"
                        isIconOnly
                        aria-label={t('pol.open')}
                      >
                        <Eye size={16} color="currentColor" />
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="light"
                      isIconOnly
                      aria-label={t('pol.edit')}
                      onPress={() => setEditing(p)}
                    >
                      <Edit2 size={16} color="currentColor" />
                    </Button>
                    <Button
                      size="sm"
                      variant="light"
                      color="danger"
                      isIconOnly
                      aria-label={t('pol.delete')}
                      onPress={() => remove(p)}
                    >
                      <Trash size={16} color="currentColor" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
      <PolicyEditor
        value={editing}
        onClose={() => setEditing(null)}
        onSaved={load}
      />
    </div>
  );
}
