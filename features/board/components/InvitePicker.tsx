'use client';
import { useEffect, useMemo, useState } from 'react';
import { CloseCircle, People, SearchNormal1, Profile } from 'iconsax-react';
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
    'inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300';

  return (
    <div className="space-y-2 rounded-xl border border-gray-200 p-3 dark:border-gray-700">
      <p className="text-sm font-medium text-gray-800 dark:text-gray-200">
        {t('boardSet.invite')}
      </p>
      {departmentIds.length + userIds.length === 0 ? (
        <p className="text-xs text-amber-600">{t('boardSet.inviteNone')}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {departmentIds.map((id) => (
            <span key={`d${id}`} className={chip}>
              <People size={12} color="currentColor" />
              {deptName(id)}
              <button
                type="button"
                onClick={() => toggleDept(id)}
                aria-label={t('board.form.remove')}
              >
                <CloseCircle size={13} color="currentColor" />
              </button>
            </span>
          ))}
          {userIds.map((id) => (
            <span key={`u${id}`} className={chip}>
              <Profile size={12} color="currentColor" />
              {userName(id)}
              <button
                type="button"
                onClick={() => toggleUser(id)}
                aria-label={t('board.form.remove')}
              >
                <CloseCircle size={13} color="currentColor" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex gap-1 rounded-lg bg-gray-100 p-0.5 text-xs font-medium dark:bg-gray-800">
        {(['departments', 'users'] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            aria-pressed={tab === k}
            className={`flex-1 rounded-md px-2 py-1.5 ${
              tab === k
                ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-900 dark:text-white'
                : 'text-gray-500'
            }`}
          >
            {t(`boardSet.inviteTab.${k}`)}
          </button>
        ))}
      </div>
      <label className="flex h-9 items-center gap-2 rounded-lg border border-gray-200 px-2.5 text-sm dark:border-gray-700">
        <SearchNormal1 size={14} color="#9CA3AF" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('boardSet.inviteSearch')}
          aria-label={t('boardSet.inviteSearch')}
          className="h-full flex-1 bg-transparent outline-none"
        />
      </label>
      <ul className="max-h-44 overflow-y-auto">
        {!data ? (
          <li className="px-2 py-2 text-xs text-gray-400">…</li>
        ) : tab === 'departments' ? (
          shownDepts.map((d) => (
            <li key={d.id}>
              <label
                className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800"
                style={{ paddingLeft: 8 + (needle ? 0 : d.depth * 14) }}
              >
                <input
                  type="checkbox"
                  checked={departmentIds.includes(d.id)}
                  onChange={() => toggleDept(d.id)}
                  className="accent-indigo-600"
                />
                {d.name}
              </label>
            </li>
          ))
        ) : (
          shownUsers.map((u) => (
            <li key={u.id}>
              <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-gray-50 dark:hover:bg-gray-800">
                <input
                  type="checkbox"
                  checked={userIds.includes(u.id)}
                  onChange={() => toggleUser(u.id)}
                  className="accent-indigo-600"
                />
                <span className="truncate">{u.name}</span>
                {u.department && (
                  <span className="ml-auto truncate pl-2 text-xs text-gray-400">
                    {u.department}
                  </span>
                )}
              </label>
            </li>
          ))
        )}
        {data &&
          (tab === 'departments' ? shownDepts : shownUsers).length === 0 && (
            <li className="px-2 py-2 text-xs text-gray-400">
              {t('boardSet.inviteEmpty')}
            </li>
          )}
      </ul>
      <p className="text-[11px] text-gray-400">{t('boardSet.inviteHint')}</p>
    </div>
  );
}
