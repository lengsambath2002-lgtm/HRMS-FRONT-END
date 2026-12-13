'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Input } from '@nextui-org/react';
import { ArrowDown2, ArrowRight2, SearchNormal1 } from 'iconsax-react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/features/employees/api/management';
import {
  data,
  Person,
  reportingFor,
  reportingTree,
  ReportNode
} from '@/features/org/api/org';
import { EmptyState, PersonAvatar } from '@/features/org/components/common';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { PanelSkeleton } from '@/components/ui/skeletons';

type PersonDetail = {
  person: Person;
  managers: Person[];
  directReports: Person[];
  indirectReportCount: number;
};

const count = (n: ReportNode): number =>
  n.reports.reduce((a, r) => a + 1 + count(r), 0);

/** Who reports to whom (first approvers), as a tree, with one person's line on the side. */
export default function ReportingView() {
  const { t } = useI18n();
  const [tree, setTree] = useState<ReportNode[] | null>(null);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [detail, setDetail] = useState<PersonDetail | null>(null);

  useEffect(() => {
    reportingTree()
      .then((r) => {
        const list = data<ReportNode[]>(r) || [];
        setTree(list);
        setOpen(new Set(list.filter((n) => n.reports.length).map((n) => n.id)));
      })
      .catch((e) =>
        toast.error(errorMessage(e, 'Could not load reporting lines.'))
      );
  }, []);

  useEffect(() => {
    if (!selected) return setDetail(null);
    reportingFor(selected)
      .then((r) => setDetail(data(r)))
      .catch(() => setDetail(null));
  }, [selected]);

  const match = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s || !tree) return null;
    const keep = new Set<number>();
    const walk = (n: ReportNode, path: number[]): boolean => {
      const hit =
        n.name.toLowerCase().includes(s) ||
        (n.position || '').toLowerCase().includes(s);
      let any = hit;
      n.reports.forEach((r) => {
        if (walk(r, [...path, n.id])) any = true;
      });
      if (any) keep.add(n.id);
      return any;
    };
    tree.forEach((n) => walk(n, []));
    return keep;
  }, [q, tree]);

  if (!tree) {
    return (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        <PanelSkeleton rows={6} />
        <PanelSkeleton rows={3} />
      </div>
    );
  }
  const managers = tree.filter((n) => n.reports.length);
  const loose = tree.filter((n) => !n.reports.length);

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-semibold text-gray-800 dark:text-white">
              {t('org.tab.reporting')}
            </h3>
            <p className="text-xs text-gray-500">{t('org.reportingHint')}</p>
          </div>
          <div className="w-64">
            <Input
              size="sm"
              placeholder={t('org.findPerson')}
              value={q}
              onValueChange={setQ}
              isClearable
              onClear={() => setQ('')}
              startContent={<SearchNormal1 size="14" color="#9CA3AF" />}
            />
          </div>
        </div>
        {managers.length === 0 && loose.length === 0 ? (
          <EmptyState title={t('org.noOneYet')} />
        ) : (
          <>
            {managers.map((n) => (
              <Node
                key={n.id}
                node={n}
                depth={0}
                open={open}
                setOpen={setOpen}
                match={match}
                selected={selected}
                onSelect={setSelected}
              />
            ))}
            {loose.length > 0 &&
              (!match || loose.some((n) => match.has(n.id))) && (
                <div className="mt-4 border-t border-gray-100 pt-3 dark:border-gray-800">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-600">
                    {t('org.noApproverYet', { n: loose.length })}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {loose
                      .filter((n) => !match || match.has(n.id))
                      .map((n) => (
                        <button
                          type="button"
                          key={n.id}
                          onClick={() => setSelected(n.id)}
                          className="flex items-center gap-2 rounded-full border border-gray-100 py-1 pl-1 pr-3 text-sm hover:border-[#596AF4] dark:border-gray-800"
                        >
                          <PersonAvatar
                            name={n.name}
                            photo={n.photo}
                            size={22}
                          />
                          {n.name}
                        </button>
                      ))}
                  </div>
                </div>
              )}
          </>
        )}
      </section>

      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm dark:border-gray-800 dark:bg-gray-900">
        {!detail ? (
          <EmptyState
            title={t('org.pickPerson')}
            hint={t('org.pickPersonHint')}
          />
        ) : (
          <div>
            <div className="flex items-center gap-3">
              <PersonAvatar
                name={detail.person.name}
                photo={detail.person.photo}
                size={44}
              />
              <div className="min-w-0">
                <p className="truncate font-semibold text-gray-800 dark:text-white">
                  {detail.person.name}
                </p>
                <p className="truncate text-xs text-gray-500">
                  {[detail.person.position, detail.person.unitPath]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-gray-500">
              {t('org.reportsTo')}
            </p>
            {detail.managers.length === 0 ? (
              <p className="mt-1 text-sm text-amber-600">{t('org.noOne')}</p>
            ) : (
              <ol className="mt-2 space-y-1">
                {detail.managers.map((m, i) => (
                  <li
                    key={m.id}
                    className="flex items-center gap-2"
                    style={{ paddingLeft: i * 12 }}
                  >
                    <span className="text-[10px] text-gray-400">
                      {i === 0 ? 'L1' : `L${i + 1}`}
                    </span>
                    <PersonAvatar name={m.name} photo={m.photo} size={24} />
                    <button
                      type="button"
                      className="truncate text-sm hover:text-[#596AF4]"
                      onClick={() => setSelected(m.id)}
                    >
                      {m.name}
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-5 text-xs font-semibold uppercase tracking-wide text-gray-500">
              {t('org.directReports', { n: detail.directReports.length })}
              {detail.indirectReportCount > 0 && (
                <span className="font-normal normal-case text-gray-400">
                  {' '}
                  · {t('org.moreBelow', { n: detail.indirectReportCount })}
                </span>
              )}
            </p>
            <div className="mt-2 space-y-1">
              {detail.directReports.map((r) => (
                <button
                  type="button"
                  key={r.id}
                  onClick={() => setSelected(r.id)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-gray-50 dark:hover:bg-gray-800"
                >
                  <PersonAvatar name={r.name} photo={r.photo} size={26} />
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{r.name}</span>
                    <span className="block truncate text-[11px] text-gray-500">
                      {r.position || r.unitName}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function Node({
  node,
  depth,
  open,
  setOpen,
  match,
  selected,
  onSelect
}: {
  node: ReportNode;
  depth: number;
  open: Set<number>;
  setOpen: React.Dispatch<React.SetStateAction<Set<number>>>;
  match: Set<number> | null;
  selected: number | null;
  onSelect: (id: number) => void;
}) {
  if (match && !match.has(node.id)) return null;
  const isOpen = match ? true : open.has(node.id);
  const total = count(node);
  return (
    <div>
      <div
        className={`flex cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-2 ${
          selected === node.id
            ? 'bg-[#E5F2FF] dark:bg-gray-800'
            : 'hover:bg-gray-50 dark:hover:bg-gray-800/60'
        }`}
        style={{ paddingLeft: 4 + depth * 22 }}
        onClick={() => onSelect(node.id)}
      >
        <button
          type="button"
          className={`flex h-5 w-5 items-center justify-center rounded hover:bg-gray-200 ${
            node.reports.length ? '' : 'invisible'
          }`}
          onClick={(e) => {
            e.stopPropagation();
            setOpen((s) => {
              const n = new Set(s);
              n.has(node.id) ? n.delete(node.id) : n.add(node.id);
              return n;
            });
          }}
          aria-label="Toggle"
        >
          {isOpen ? (
            <ArrowDown2 size="12" color="#6B7280" />
          ) : (
            <ArrowRight2 size="12" color="#6B7280" />
          )}
        </button>
        <PersonAvatar name={node.name} photo={node.photo} size={28} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-gray-800 dark:text-gray-100">
            {node.name}
          </p>
          <p className="truncate text-[11px] text-gray-500">
            {[node.position, node.unitName].filter(Boolean).join(' · ')}
          </p>
        </div>
        {total > 0 && (
          <span className="rounded-full bg-[#E5F2FF] px-2 text-[11px] font-medium text-[#3B4BD8]">
            {total}
          </span>
        )}
      </div>
      {isOpen &&
        node.reports.map((r) => (
          <Node
            key={r.id}
            node={r}
            depth={depth + 1}
            open={open}
            setOpen={setOpen}
            match={match}
            selected={selected}
            onSelect={onSelect}
          />
        ))}
    </div>
  );
}
