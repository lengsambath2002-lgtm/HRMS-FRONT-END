'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown2, ArrowRight2 } from 'iconsax-react';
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
import { IconButton } from '@/components/ui/icon-button';
import { SearchBox } from '@/components/lists/RequestFilters';

const PANEL = 'rounded-2xl border border-border bg-background p-4 sm:p-5';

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
        toast.error(errorMessage(e, t('empxOrg.loadReportingFailed')))
      );
    // load once; the language only changes the error text
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      <section className={PANEL}>
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-foreground">
              {t('org.tab.reporting')}
            </h3>
            <p className="text-sm text-muted-foreground">
              {t('org.reportingHint')}
            </p>
          </div>
          <SearchBox
            value={q}
            onChange={setQ}
            placeholder={t('org.findPerson')}
            className="sm:w-64 sm:shrink-0"
          />
        </div>
        {managers.length === 0 && loose.length === 0 ? (
          <EmptyState title={t('org.noOneYet')} />
        ) : (
          <>
            <ul role="list" aria-label={t('org.tab.reporting')}>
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
            </ul>
            {loose.length > 0 &&
              (!match || loose.some((n) => match.has(n.id))) && (
                <div className="mt-4 border-t border-border pt-3">
                  <p className="mb-2 text-xs font-semibold uppercase text-warning-text">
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
                          aria-current={selected === n.id ? 'true' : undefined}
                          className={`flex min-h-10 items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm text-foreground transition-colors duration-150 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                            selected === n.id
                              ? 'border-primary bg-primary-soft font-medium text-primary-text'
                              : 'border-border'
                          }`}
                        >
                          <PersonAvatar
                            name={n.name}
                            photo={n.photo}
                            size={28}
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

      <section
        className={`${PANEL} xl:sticky xl:top-0 xl:self-start`}
        aria-live="polite"
      >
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
                <p className="break-words font-semibold text-foreground">
                  {detail.person.name}
                </p>
                <p className="break-words text-sm text-muted-foreground">
                  {[detail.person.position, detail.person.unitPath]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
            </div>
            <h4 className="mt-5 text-xs font-semibold uppercase text-muted-foreground">
              {t('org.reportsTo')}
            </h4>
            {detail.managers.length === 0 ? (
              <p className="mt-1 text-sm text-warning-text">{t('org.noOne')}</p>
            ) : (
              <ol className="mt-2 space-y-1">
                {detail.managers.map((m, i) => (
                  <li
                    key={m.id}
                    className="flex items-center gap-2"
                    style={{ paddingLeft: i * 12 }}
                  >
                    <span className="min-w-6 text-xs font-medium tabular-nums text-muted-foreground">
                      {t('empxOrg.levelN', { n: i + 1 })}
                    </span>
                    <PersonAvatar name={m.name} photo={m.photo} size={24} />
                    <button
                      type="button"
                      className="min-h-10 min-w-0 break-words rounded-lg px-1 text-left text-sm text-foreground hover:text-primary-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => setSelected(m.id)}
                    >
                      {m.name}
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <h4 className="mt-5 text-xs font-semibold uppercase text-muted-foreground">
              {t('org.directReports', { n: detail.directReports.length })}
              {detail.indirectReportCount > 0 && (
                <span className="font-normal normal-case">
                  {' '}
                  · {t('org.moreBelow', { n: detail.indirectReportCount })}
                </span>
              )}
            </h4>
            <div className="mt-2 space-y-1">
              {detail.directReports.map((r) => (
                <button
                  type="button"
                  key={r.id}
                  onClick={() => setSelected(r.id)}
                  className="flex min-h-10 w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors duration-150 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
                >
                  <PersonAvatar name={r.name} photo={r.photo} size={28} />
                  <span className="min-w-0">
                    <span className="block break-words text-sm text-foreground">
                      {r.name}
                    </span>
                    <span className="block break-words text-xs text-muted-foreground">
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
  const { t } = useI18n();
  if (match && !match.has(node.id)) return null;
  const isOpen = match ? true : open.has(node.id);
  const total = count(node);
  const isSelected = selected === node.id;
  const hasKids = node.reports.length > 0;
  return (
    <li>
      <div
        className={`relative flex items-center gap-1.5 rounded-lg py-1 pr-2 transition-colors duration-150 ${
          isSelected
            ? 'bg-primary-soft'
            : 'hover:bg-gray-50 dark:hover:bg-white/5'
        }`}
        style={{ paddingLeft: 4 + depth * 20 }}
      >
        {hasKids ? (
          <IconButton
            size="sm"
            tooltip={false}
            label={t(isOpen ? 'empxOrg.collapse' : 'empxOrg.expand', {
              name: node.name
            })}
            aria-expanded={isOpen}
            className="relative z-10 shrink-0"
            onClick={() =>
              setOpen((s) => {
                const n = new Set(s);
                n.has(node.id) ? n.delete(node.id) : n.add(node.id);
                return n;
              })
            }
            icon={
              isOpen ? (
                <ArrowDown2 size="14" color="currentColor" />
              ) : (
                <ArrowRight2 size="14" color="currentColor" />
              )
            }
          />
        ) : (
          <span aria-hidden className="h-8 w-8 shrink-0" />
        )}
        <PersonAvatar name={node.name} photo={node.photo} size={28} />
        {/* the whole row selects (stretched button); the expand button sits above it */}
        <button
          type="button"
          onClick={() => onSelect(node.id)}
          aria-current={isSelected ? 'true' : undefined}
          className="min-h-10 min-w-0 flex-1 rounded-lg text-left after:absolute after:inset-0 after:rounded-lg after:content-[''] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          <span
            className={`block break-words text-sm ${
              isSelected
                ? 'font-semibold text-primary-text'
                : 'font-medium text-foreground'
            }`}
          >
            {node.name}
          </span>
          <span className="block break-words text-xs text-muted-foreground">
            {[node.position, node.unitName].filter(Boolean).join(' · ')}
          </span>
        </button>
        {total > 0 && (
          <span className="shrink-0 rounded-full bg-primary-soft px-2 text-xs font-medium tabular-nums text-primary-text">
            {total}
          </span>
        )}
      </div>
      {isOpen && hasKids && (
        <ul role="list">
          {node.reports.map((r) => (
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
        </ul>
      )}
    </li>
  );
}
