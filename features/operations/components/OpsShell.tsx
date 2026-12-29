'use client';
import React, { useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Skeleton } from '@/components/ui/skeleton';
import { ListSkeleton } from '@/components/ui/skeletons';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MyAccess, useMyAccess } from '@/hooks/useNavAccess';
import { useI18n } from '@/lib/i18n/LanguageProvider';

export type OpsTab = {
  key: string;
  icon: React.ComponentType<any>;
  /** permission(s) that open the tab; any one is enough (HR always can) */
  permission: string | string[];
  /** @deprecated no longer shown (tab icons use the theme colour); kept so old callers compile */
  color?: string;
};

/** True when the signed-in role opens at least one of these tabs (HR admins open them all). */
export function canOpenAnyTab(
  tabs: Pick<OpsTab, 'permission'>[],
  access: Pick<MyAccess, 'baseRole' | 'permissions'> | null | undefined
) {
  if (!access) return false;
  if (access.baseRole === 'HR_ADMIN') return true;
  return tabs.some((tab) =>
    [tab.permission].flat().some((p) => access.permissions.includes(p))
  );
}

/**
 * Layout of the HR operations (leave, overtime, attendance): level-2 underline tabs, a toolbar row
 * and the content (docs/UI_REVIEW.md §4.5). Tabs follow the signed-in role's permissions; tabs the
 * role can't use are hidden, never shown disabled. Standalone the tab is kept in ?tab=; embedded
 * in Settings (which owns ?tab=) it is kept in ?sub=.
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

  const loading = (
    <div className="space-y-4">
      <div className="flex gap-4 overflow-hidden border-b border-border pb-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-5 w-24 flex-shrink-0" />
        ))}
      </div>
      <ListSkeleton rows={4} />
    </div>
  );

  const noAccess = <EmptyState compact title={t('settings.noAccess')} />;

  // Level-2 navigation: underline tabs; the hint of the open tab sits next to its toolbar.
  const body = (
    <Tabs value={tab} onValueChange={go}>
      <TabsList variant="underline" aria-label={title}>
        {allowed.map(({ key, icon: Icon }) => (
          <TabsTrigger key={key} value={key} className="group gap-2">
            <Icon
              size={18}
              color="currentColor"
              variant={key === tab ? 'Bold' : 'Linear'}
              aria-hidden
            />
            {t(`${i18nPrefix}.tab.${key}`)}
          </TabsTrigger>
        ))}
      </TabsList>
      {tab && (
        <TabsContent value={tab} className="space-y-3">
          <div className="flex min-h-10 flex-wrap items-center gap-2">
            <p className="mr-auto min-w-0 basis-full text-sm text-muted-foreground sm:basis-auto">
              {t(`${i18nPrefix}.hint.${tab}`)}
            </p>
            {view?.toolbar}
          </div>
          <div className="min-w-0">{view?.content}</div>
        </TabsContent>
      )}
    </Tabs>
  );

  if (embedded) {
    if (!access) return loading;
    if (!allowed.length) return noAccess;
    return body;
  }

  return (
    <PageShell width="full">
      <PageHeader icon={icon} title={title} subtitle={subtitle} />
      <Card className="p-4 sm:p-5">
        {!access ? loading : allowed.length === 0 ? noAccess : body}
      </Card>
    </PageShell>
  );
}

/** Shared toolbar controls */
export const YEARS = (() => {
  const y = new Date().getFullYear();
  return [y - 2, y - 1, y, y + 1];
})();
