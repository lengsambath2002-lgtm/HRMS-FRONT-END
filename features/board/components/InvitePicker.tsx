'use client';
import { useEffect, useMemo, useState } from 'react';
import { CloseCircle, People, Profile } from 'iconsax-react';
import { SearchBox } from '@/components/lists/RequestFilters';
import { Spinner } from '@/components/ui/skeletons';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { InvitePeople, getInvitePeople } from '@/features/board/api/board';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/**
 * Who is invited to a private board: departments (their sub-units are included) and single people.
 * Shows the chosen ones as chips and a searchable list to add more.
 */
export default function InvitePicker({
  departmentIds,
  userIds,
  onChange
}: {
  departmentIds: number[];
  userIds: number[];
  onChange: (departmentIds: number[], userIds: number[]) => void;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<InvitePeople | null>(null);
  const [tab, setTab] = useState<'departments' | 'users'>('departments');
  const [q, setQ] = useState('');

  useEffect(() => {
    getInvitePeople()
      .then((r) => setData(r.data?.payload ?? { departments: [], users: [] }))
      .catch(() => setData({ departments: [], users: [] }));
  }, []);

  // departments as a tree, in order, with their depth
  const depts = useMemo(() => {
    const list = data?.departments ?? [];
    const kids = new Map<number | null, typeof list>();
    const ids = new Set(list.map((d) => d.id));
    for (const d of list) {
      const p = d.parentId != null && ids.has(d.parentId) ? d.parentId : null;
      kids.set(p, [...(kids.get(p) ?? []), d]);
    }
    const out: { id: number; name: string; depth: number }[] = [];
    const walk = (p: number | null, depth: number) => {
      for (const d of kids.get(p) ?? []) {
        out.push({ id: d.id, name: d.name, depth });
        if (depth < 20) walk(d.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }, [data]);

  const needle = q.trim().toLowerCase();
  const shownDepts = depts.filter(
    (d) => !needle || d.name.toLowerCase().includes(needle)
  );
  const shownUsers = (data?.users ?? []).filter(
    (u) =>
      !needle ||
      u.name?.toLowerCase().includes(needle) ||
      u.department?.toLowerCase().includes(needle)
  );

  const deptName = (id: number) =>
    data?.departments.find((d) => d.id === id)?.name ?? `#${id}`;
  const userName = (id: number) =>
    data?.users.find((u) => u.id === id)?.name ?? `#${id}`;

  const toggleDept = (id: number) =>
    onChange(
      departmentIds.includes(id)
        ? departmentIds.filter((x) => x !== id)
        : [...departmentIds, id],
      userIds
    );
  const toggleUser = (id: number) =>
    onChange(
      departmentIds,
      userIds.includes(id) ? userIds.filter((x) => x !== id) : [...userIds, id]
    );

  const chip =
    'inline-flex max-w-full items-center gap-1 rounded-full bg-primary-soft py-0.5 pl-2.5 pr-0.5 text-xs font-medium text-primary-text';
  const removeBtn =
    'relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring after:absolute after:-inset-1.5 after:content-[""]';
  const row =
    'flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-sm text-foreground hover:bg-gray-50 dark:hover:bg-white/5';
  const box = 'h-4 w-4 shrink-0 cursor-pointer accent-primary';

  return (
    <div className="space-y-3 rounded-2xl border border-border p-3 sm:p-4">
      <p className="text-sm font-medium text-foreground">
        {t('boardSet.invite')}
      </p>
      {departmentIds.length + userIds.length === 0 ? (
        <p className="text-xs font-medium text-warning-text">
          {t('boardSet.inviteNone')}
        </p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {departmentIds.map((id) => (
            <li key={`d${id}`} className={chip}>
              <People size={12} color="currentColor" aria-hidden />
              <span className="truncate">{deptName(id)}</span>
              <button
                type="button"
                onClick={() => toggleDept(id)}
                aria-label={t('boardx.removeName', { name: deptName(id) })}
                className={removeBtn}
              >
                <CloseCircle size={14} color="currentColor" aria-hidden />
              </button>
            </li>
          ))}
          {userIds.map((id) => (
            <li key={`u${id}`} className={chip}>
              <Profile size={12} color="currentColor" aria-hidden />
              <span className="truncate">{userName(id)}</span>
              <button
                type="button"
                onClick={() => toggleUser(id)}
                aria-label={t('boardx.removeName', { name: userName(id) })}
                className={removeBtn}
              >
                <CloseCircle size={14} color="currentColor" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as 'departments' | 'users')}
      >
        <TabsList
          variant="segmented"
          aria-label={t('boardx.inviteFrom')}
          className="flex w-full"
        >
          {(['departments', 'users'] as const).map((k) => (
            <TabsTrigger key={k} value={k} className="flex-1">
              {t(`boardSet.inviteTab.${k}`)}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <SearchBox
        value={q}
        onChange={setQ}
        placeholder={t('boardSet.inviteSearch')}
      />
      <ul className="custom-scroll max-h-48 overflow-y-auto">
        {!data ? (
          <li className="flex justify-center py-3">
            <Spinner size="sm" />
          </li>
        ) : tab === 'departments' ? (
          shownDepts.map((d) => (
            <li key={d.id}>
              <label
                className={row}
                style={{ paddingLeft: 8 + (needle ? 0 : d.depth * 16) }}
              >
                <input
                  type="checkbox"
                  checked={departmentIds.includes(d.id)}
                  onChange={() => toggleDept(d.id)}
                  className={box}
                />
                <span className="min-w-0 break-words">{d.name}</span>
              </label>
            </li>
          ))
        ) : (
          shownUsers.map((u) => (
            <li key={u.id}>
              <label className={row}>
                <input
                  type="checkbox"
                  checked={userIds.includes(u.id)}
                  onChange={() => toggleUser(u.id)}
                  className={box}
                />
                <span className="min-w-0 truncate">{u.name}</span>
                {u.department && (
                  <span className="ml-auto min-w-0 truncate pl-2 text-xs text-muted-foreground">
                    {u.department}
                  </span>
                )}
              </label>
            </li>
          ))
        )}
        {data &&
          (tab === 'departments' ? shownDepts : shownUsers).length === 0 && (
            <li className="px-2 py-3 text-sm text-muted-foreground">
              {t('boardSet.inviteEmpty')}
            </li>
          )}
      </ul>
      <p className="text-xs text-muted-foreground">
        {t('boardSet.inviteHint')}
      </p>
    </div>
  );
}
