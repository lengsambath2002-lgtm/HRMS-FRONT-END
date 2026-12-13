'use client';
import React, { useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { ListSkeleton } from '@/components/ui/skeletons';
import PageHeader from '@/components/management/PageHeader';
import { MyAccess, useMyAccess } from '@/hooks/useNavAccess';
import { useI18n } from '@/lib/i18n/LanguageProvider';

export type OpsTab = {
  key: string;
  icon: React.ComponentType<any>;
  /** permission(s) that open the tab; any one is enough (HR always can) */
  permission: string | string[];
  color: string;
};

/**
 * Layout of the HR operations (leave, overtime, attendance): tabs, a toolbar row and the content. Tabs
 * follow the signed-in role's permissions. Standalone the tab is kept in ?tab=; embedded in Settings
 * (which owns ?tab=) it is kept in ?sub= and shown as a compact tab row.
 */
export default function OpsShell({
  icon,
  title,
  subtitle,
  tabs,
  i18nPrefix,
  render,
  embedded = false
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  tabs: OpsTab[];
  /** messages under `${i18nPrefix}.tab.<key>` and `${i18nPrefix}.hint.<key>` */
  i18nPrefix: string;
  embedded?: boolean;
  render: (
    tab: string,
    access: MyAccess & {
      can: (p: string) => boolean;
      go: (tab: string) => void;
    }
  ) => { toolbar?: React.ReactNode; content: React.ReactNode };
}) {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const token =
    typeof window !== 'undefined' ? localStorage.getItem('tid') : null;
  const access = useMyAccess(token);

  const can = useMemo(
    () => (p: string) =>
      !!access &&
      (access.baseRole === 'HR_ADMIN' || access.permissions.includes(p)),
    [access]
  );
  const allowed = useMemo(
    () => tabs.filter((tab) => [tab.permission].flat().some(can)),
    [tabs, can]
  );
  const param = embedded ? 'sub' : 'tab';
  const requested = params.get(param);
  const tab = allowed.find((x) => x.key === requested)?.key ?? allowed[0]?.key;
  const go = (key: string) => {
    const next = new URLSearchParams(params.toString());
    next.set(param, key);
    router.replace(`?${next.toString()}`, { scroll: false });
  };
  const view = access && tab ? render(tab, { ...access, can, go }) : null;

  if (embedded) {
    // while loading: the tab row, then a list
    if (!access)
      return (
        <div>
          <div className="-mx-4 -mt-4 mb-4 flex gap-4 overflow-hidden border-b border-gray-100 px-3 py-3.5 dark:border-gray-800 sm:-mx-6 sm:-mt-5 sm:px-5">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-5 w-24 flex-shrink-0" />
            ))}
          </div>
          <ListSkeleton rows={4} />
        </div>
      );
    if (!allowed.length)
      return (
        <p className="p-8 text-center text-gray-500">
          {t('settings.noAccess')}
        </p>
      );
    return (
      <div>
        <div
          ref={(el) =>
            el
              ?.querySelector<HTMLElement>('[aria-selected="true"]')
              ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
          }
          className="-mx-4 -mt-4 mb-4 flex gap-1 overflow-x-auto border-b border-gray-100 px-3 dark:border-gray-800 sm:-mx-6 sm:-mt-5 sm:px-5"
          role="tablist"
        >
          {allowed.map(({ key, icon: Icon, color }) => {
            const on = key === tab;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={on}
                title={t(`${i18nPrefix}.hint.${key}`)}
                onClick={() => go(key)}
                className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm transition ${
                  on
                    ? 'border-indigo-600 font-semibold text-gray-900 dark:text-white'
                    : 'border-transparent text-gray-500 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
              >
                <Icon
                  size={18}
                  color={on ? color : 'currentColor'}
                  variant={on ? 'Bold' : 'Linear'}
                />
                {t(`${i18nPrefix}.tab.${key}`)}
              </button>
            );
          })}
        </div>
        <div className="mb-3 flex min-h-[40px] flex-wrap items-center gap-2">
          <p className="mr-auto text-sm text-gray-500">
            {tab && t(`${i18nPrefix}.hint.${tab}`)}
          </p>
          {view?.toolbar}
        </div>
        {view?.content}
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto px-5 py-5">
      <PageHeader icon={icon} title={title} subtitle={subtitle} />
      {!access ? (
        // the tab cards, then a list
        <div>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex items-start gap-3 rounded-2xl bg-white p-4 ring-1 ring-gray-100 dark:bg-gray-900 dark:ring-gray-800"
              >
                <Skeleton className="h-10 w-10 flex-shrink-0 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-3 w-4/5" />
                </div>
              </div>
            ))}
          </div>
          <ListSkeleton rows={5} />
        </div>
      ) : allowed.length === 0 ? (
        <p className="rounded-2xl border border-gray-100 p-10 text-center text-gray-500 dark:border-gray-800">
          {t('settings.noAccess')}
        </p>
      ) : (
        <>
          <div
            className={`mb-4 grid gap-3 sm:grid-cols-2 ${
              allowed.length >= 4
                ? 'xl:grid-cols-4'
                : allowed.length === 3
                ? 'xl:grid-cols-3'
                : 'xl:grid-cols-2'
            }`}
          >
            {allowed.map(({ key, icon: Icon, color }) => {
              const on = key === tab;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => go(key)}
                  aria-current={on ? 'page' : undefined}
                  className={`flex items-start gap-3 rounded-2xl bg-white p-4 text-left transition dark:bg-gray-900 ${
                    on
                      ? 'shadow-sm ring-2 ring-indigo-500'
                      : 'ring-1 ring-gray-100 hover:ring-gray-200 dark:ring-gray-800'
                  }`}
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{ background: `${color}14` }}
                  >
                    <Icon
                      size={20}
                      color={color}
                      variant={on ? 'Bold' : 'Linear'}
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-gray-800 dark:text-gray-100">
                      {t(`${i18nPrefix}.tab.${key}`)}
                    </span>
                    <span className="block text-xs text-gray-500">
                      {t(`${i18nPrefix}.hint.${key}`)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mb-3 flex min-h-[52px] flex-wrap items-center gap-2 rounded-2xl border border-gray-100 bg-white px-3 py-2.5 dark:border-gray-800 dark:bg-gray-900">
            <h2 className="mr-auto text-sm font-semibold text-gray-700 dark:text-gray-200">
              {tab && t(`${i18nPrefix}.tab.${tab}`)}
            </h2>
            {view?.toolbar}
          </div>

          <div className="rounded-2xl border border-gray-100 bg-white p-3 dark:border-gray-800 dark:bg-gray-900">
            {view?.content}
          </div>
        </>
      )}
    </div>
  );
}

/** Shared toolbar controls */
export const YEARS = (() => {
  const y = new Date().getFullYear();
  return [y - 2, y - 1, y, y + 1];
})();
