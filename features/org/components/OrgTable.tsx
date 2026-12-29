'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '@nextui-org/react';
import { DocumentDownload, DocumentText, Printer } from 'iconsax-react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/features/employees/api/management';
import { ChartNode, data, orgChart } from '@/features/org/api/org';
import { EmptyState } from '@/features/org/components/common';
import { totalPeople } from '@/features/org/components/OrgChart';
import {
  DocCell,
  DocTable,
  printDocTable,
  saveDocTableAsExcel,
  saveDocTableAsWord
} from '@/lib/docTable';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { SearchBox } from '@/components/lists/RequestFilters';

type Chart = { company: { name: string }; units: ChartNode[] };
type T = (key: string, vars?: Record<string, unknown>) => string;

const words = (q: string) =>
  q.trim().toLowerCase().split(/\s+/).filter(Boolean);
const hit = (w: string[], ...fields: (string | null | undefined)[]) => {
  const hay = fields.join(' ').toLowerCase();
  return w.every((x) => hay.includes(x));
};

/** The top unit when it is the company or group itself (then it is the document's title, not a row). */
const companyUnit = (c: Chart) =>
  c.units.length === 1 &&
  (c.units[0].type === 'COMPANY' || c.units[0].type === 'GROUP')
    ? c.units[0]
    : null;

/**
 * Units as a document table: one column per level (e.g. Division | Team), each unit's name merged down
 * over the units under it, then head, position and staff. A unit with units under it has its own
 * "Head office" row for its head and the people directly in it. Search keeps the matching units and the
 * units above them.
 */
function unitsDoc(c: Chart, q: string, t: T, date: string): DocTable {
  const w = words(q);
  const top = companyUnit(c);
  const roots = top ? top.children : c.units;
  const matches = (n: ChartNode) =>
    hit(w, n.name, n.code, n.typeLabel, n.head?.name, n.head?.position);
  const keep = new Map<number, boolean>();
  const kept = (n: ChartNode): boolean => {
    const k = keep.get(n.id);
    if (k != null) return k;
    const v = !w.length || matches(n) || n.children.some(kept);
    keep.set(n.id, v);
    return v;
  };
  const shownRoots = roots.filter(kept);

  // levels and their names (the unit types found at each level)
  const labels: Set<string>[] = [];
  const depth = (n: ChartNode, l: number) => {
    // the type's name in the app language (the server's label is English)
    (labels[l] ||= new Set()).add(t(`org.type.${n.type}`));
    n.children.filter(kept).forEach((k) => depth(k, l + 1));
  };
  shownRoots.forEach((r) => depth(r, 0));
  const levels = Math.max(1, labels.length);
  const levelNames = Array.from({ length: levels }, (_, l) => {
    const s = Array.from(labels[l] || []);
    return s.length && s.length <= 2
      ? s.join(' / ')
      : `${t('org.table.col.unit')} ${l + 1}`;
  });

  const rows: DocCell[][] = [];
  let no = 0;
  const person = (n: ChartNode): DocCell[] => [
    n.head
      ? { text: n.head.name }
      : { text: t('org.table.noHead'), muted: true },
    { text: n.head?.position || '' },
    { text: String(n.memberCount || 0), align: 'right' }
  ];
  const under = (n: ChartNode): number =>
    n.children.filter(kept).reduce((a, k) => a + 1 + under(k), 0);

  if (top && (!w.length || matches(top)))
    rows.push([
      { text: String(++no), align: 'center' },
      {
        text: top.name,
        note: t('org.doc.headOffice'),
        colSpan: levels,
        bold: true
      },
      ...person(top)
    ]);

  const walk = (n: ChartNode, l: number) => {
    const k = under(n);
    const total = totalPeople(n);
    if (k > 0) {
      rows.push([
        { text: String(++no), align: 'center' },
        {
          text: n.name,
          note:
            total === 1
              ? t('org.doc.inTotalOne')
              : t('org.doc.inTotal', { n: total }),
          rowSpan: 1 + k,
          bold: true
        },
        {
          text: t('org.doc.headOffice'),
          muted: true,
          colSpan: levels - l - 1
        },
        ...person(n)
      ]);
      n.children.filter(kept).forEach((ch) => walk(ch, l + 1));
    } else {
      rows.push([
        { text: String(++no), align: 'center' },
        { text: n.name, colSpan: levels - l, bold: l === 0 },
        ...person(n)
      ]);
    }
  };
  shownRoots.forEach((r) => walk(r, 0));

  const staff =
    (top && (!w.length || matches(top)) ? top.memberCount || 0 : 0) +
    shownRoots.reduce((a, r) => a + totalPeople(r), 0);
  const company = top?.name || c.company.name;
  return {
    title: t('org.doc.unitsTitle'),
    subtitle: [
      company,
      t('org.doc.asOf', { date }),
      w.length ? t('org.doc.filtered', { q: q.trim() }) : ''
    ]
      .filter(Boolean)
      .join(' · '),
    header: [
      t('org.doc.no'),
      ...levelNames,
      t('org.table.col.head'),
      t('org.table.col.position'),
      t('org.doc.staff')
    ],
    widths: [4, ...levelNames.map(() => 18), 18, 20, 7],
    rows,
    footer: [
      { text: t('org.doc.total'), colSpan: 1 + levels + 2, align: 'right' },
      { text: String(staff), align: 'right' }
    ]
  };
}

/** People grouped by unit (the unit merged down over its people), the unit's head first. */
function peopleDoc(c: Chart, q: string, t: T, date: string): DocTable {
  const w = words(q);
  type P = { cells: DocCell[]; unit: string; path: string };
  const list: P[] = [];
  const headAbove: (string | undefined)[] = [];
  const walk = (n: ChartNode, above: string[], l: number) => {
    const path = [...above, n.name].join(' › ');
    headAbove[l] = n.head?.name || headAbove[l - 1];
    const members = [...(n.members || [])].sort(
      (a, b) => Number(b.id === n.head?.id) - Number(a.id === n.head?.id)
    );
    for (const m of members) {
      const isHead = n.head?.id === m.id;
      const reports = isHead
        ? headAbove[l - 1] || ''
        : n.head?.name || headAbove[l - 1] || '';
      if (!hit(w, m.name, m.loginId, m.position, m.email, path, reports))
        continue;
      list.push({
        unit: n.name,
        path,
        cells: [
          {
            text: m.name,
            note: isHead ? t('org.table.headTag') : undefined,
            bold: isHead
          },
          { text: m.loginId || '' },
          { text: m.position || '' },
          { text: reports },
          { text: m.email || '' }
        ]
      });
    }
    n.children.forEach((k) => walk(k, [...above, n.name], l + 1));
  };
  c.units.forEach((u) => walk(u, [], 0));

  const rows: DocCell[][] = [];
  list.forEach((p, i) => {
    const startsUnit = i === 0 || list[i - 1].path !== p.path;
    let span = 1;
    if (startsUnit)
      while (list[i + span] && list[i + span].path === p.path) span++;
    rows.push([
      { text: String(i + 1), align: 'center' },
      ...(startsUnit
        ? [
            {
              text: p.unit,
              note: p.path !== p.unit ? p.path : undefined,
              rowSpan: span,
              bold: true
            } as DocCell
          ]
        : []),
      ...p.cells
    ]);
  });
  return {
    title: t('org.doc.peopleTitle'),
    subtitle: [
      companyUnit(c)?.name || c.company.name,
      t('org.doc.asOf', { date }),
      w.length ? t('org.doc.filtered', { q: q.trim() }) : ''
    ]
      .filter(Boolean)
      .join(' · '),
    header: [
      t('org.doc.no'),
      t('org.table.col.unit'),
      t('org.table.col.name'),
      t('org.table.col.id'),
      t('org.table.col.position'),
      t('org.table.col.reportsTo'),
      t('org.table.col.email')
    ],
    widths: [4, 20, 16, 10, 18, 14, 18],
    rows,
    footer: [
      { text: t('org.doc.total'), colSpan: 6, align: 'right' },
      {
        text:
          list.length === 1
            ? t('org.doc.peopleOne')
            : t('org.doc.people', { n: list.length }),
        align: 'right'
      }
    ]
  };
}

/**
 * The organization as a table laid out like an official document (title, date, merged cells, total),
 * for units or people. Search narrows it; what is shown can be saved as Excel or Word, or printed /
 * saved as PDF.
 */
export default function OrgTable() {
  const { t, lang } = useI18n() as any;
  const [chart, setChart] = useState<Chart | null>(null);
  const [view, setView] = useState<'units' | 'people'>('units');
  const [q, setQ] = useState('');

  useEffect(() => {
    orgChart(true)
      .then((r) => setChart(data<Chart>(r)))
      .catch((e) => {
        toast.error(errorMessage(e, t('org.table.loadFailed')));
        setChart({ company: { name: '' }, units: [] });
      });
  }, [t]);

  const today = new Date();
  // Khmer month names from our own list (browsers fall back to English for km-KH)
  const date = formatDate(today, lang, {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
  const doc = useMemo(
    () =>
      chart
        ? view === 'units'
          ? unitsDoc(chart, q, t, date)
          : peopleDoc(chart, q, t, date)
        : null,
    [chart, view, q, t, date]
  );
  const counts = useMemo(() => {
    let units = 0,
      people = 0;
    const walk = (n: ChartNode) => {
      units++;
      people += (n.members || []).length;
      n.children.forEach(walk);
    };
    chart?.units.forEach(walk);
    return { units, people };
  }, [chart]);

  const fileBase = () =>
    `${doc?.subtitle?.split(' · ')[0] || 'Company'} ${
      view === 'units' ? 'organization' : 'staff list'
    } ${today.toISOString().slice(0, 10)}`;

  const run = async (kind: 'excel' | 'word' | 'pdf') => {
    if (!doc) return;
    try {
      if (kind === 'excel')
        await saveDocTableAsExcel(doc, `${fileBase()}.xlsx`);
      else if (kind === 'word') saveDocTableAsWord(doc, `${fileBase()}.doc`);
      else printDocTable(doc);
      if (kind !== 'pdf') toast.success(t('org.table.exported'));
    } catch (e) {
      toast.error(errorMessage(e, t('org.table.exportFailed')));
    }
  };

  const empty = !doc || doc.rows.length === 0;

  return (
    <Tabs
      value={view}
      onValueChange={(v) => setView(v as 'units' | 'people')}
      className="rounded-2xl border border-border bg-background"
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3">
        <TabsList aria-label={t('org.table.show')}>
          {(['units', 'people'] as const).map((v) => (
            <TabsTrigger key={v} value={v}>
              {t(`org.table.${v}`)}{' '}
              <span className="tabular-nums text-muted-foreground">
                ({counts[v]})
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
        <SearchBox
          value={q}
          onChange={setQ}
          placeholder={t('org.table.search')}
          className="min-w-0 flex-1 basis-full sm:max-w-sm sm:basis-56"
        />
        <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
          <Button
            size="sm"
            variant="bordered"
            className="h-10 flex-1 sm:h-9 sm:flex-none"
            startContent={<DocumentDownload size={16} color="currentColor" />}
            isDisabled={empty}
            onPress={() => run('excel')}
          >
            {t('org.doc.excel')}
          </Button>
          <Button
            size="sm"
            variant="bordered"
            className="h-10 flex-1 sm:h-9 sm:flex-none"
            startContent={<DocumentText size={16} color="currentColor" />}
            isDisabled={empty}
            onPress={() => run('word')}
          >
            {t('org.doc.word')}
          </Button>
          <Button
            size="sm"
            color="primary"
            className="h-10 flex-1 sm:h-9 sm:flex-none"
            startContent={<Printer size={16} color="currentColor" />}
            isDisabled={empty}
            onPress={() => run('pdf')}
          >
            {t('org.doc.pdf')}
          </Button>
        </div>
      </div>

      <TabsContent
        value={view}
        className="mt-0 overflow-auto rounded-b-2xl rounded-t-none bg-canvas p-4 sm:p-6 md:max-h-[calc(100vh-300px)]"
      >
        {!chart ? (
          <div className="space-y-2">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : counts.units === 0 ? (
          <EmptyState title={t('org.noUnits')} hint={t('org.chartEmptyHint')} />
        ) : empty ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            {t('org.table.noMatch')}
          </p>
        ) : (
          <>
            {/* phones: the same rows as stacked cards (Excel / Word / PDF still use the document) */}
            <div className="md:hidden">
              <h2 className="text-base font-semibold text-foreground">
                {doc!.title}
              </h2>
              {doc!.subtitle && (
                <p className="mb-3 text-xs text-muted-foreground">
                  {doc!.subtitle}
                </p>
              )}
              <DocCardsView doc={doc!} />
            </div>
            {/* tablet and desktop: the page of a document */}
            <article className="mx-auto hidden min-w-[760px] max-w-6xl rounded-2xl border border-border bg-background px-6 py-6 sm:px-10 md:block">
              <h2 className="text-center text-lg font-bold text-foreground">
                {doc!.title}
              </h2>
              {doc!.subtitle && (
                <p className="mb-5 mt-1 text-center text-sm text-muted-foreground">
                  {doc!.subtitle}
                </p>
              )}
              <DocTableView doc={doc!} />
            </article>
          </>
        )}
      </TabsContent>
    </Tabs>
  );
}

/**
 * The document rows as cards (phones). Merged cells are spread back over the rows and columns
 * they cover, so every card shows its unit / level values with the column names as labels.
 */
function DocCardsView({ doc }: { doc: DocTable }) {
  const n = doc.header.length;
  const grid: (DocCell | undefined)[][] = [];
  const carry: ({ cell: DocCell; left: number } | undefined)[] = [];
  for (const row of doc.rows) {
    const out: (DocCell | undefined)[] = new Array(n);
    let col = 0;
    const fillCarry = () => {
      while (col < n && carry[col] && carry[col]!.left > 0) {
        out[col] = carry[col]!.cell;
        carry[col]!.left--;
        col++;
      }
    };
    for (const c of row) {
      fillCarry();
      const span = Math.max(1, c.colSpan || 1);
      for (let k = 0; k < span && col + k < n; k++) {
        out[col + k] = c;
        carry[col + k] =
          (c.rowSpan || 1) > 1
            ? { cell: c, left: (c.rowSpan || 1) - 1 }
            : undefined;
      }
      col += span;
    }
    fillCarry();
    grid.push(out);
  }
  return (
    <>
      <ol className="space-y-2">
        {grid.map((cells, i) => {
          const [no, ...rest] = cells;
          return (
            <li
              key={i}
              className="rounded-2xl border border-border bg-background p-4"
            >
              <dl className="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-3 gap-y-1.5 text-sm">
                {rest.map((c, j) => {
                  const idx = j + 1;
                  if (!c || (idx > 1 && cells[idx - 1] === c)) return null;
                  if (!c.text && !c.note) return null;
                  return (
                    <React.Fragment key={idx}>
                      <dt className="text-muted-foreground">
                        {doc.header[idx]}
                      </dt>
                      <dd
                        className={`min-w-0 break-words ${
                          c.bold ? 'font-semibold' : ''
                        } ${
                          c.muted
                            ? 'italic text-muted-foreground'
                            : 'text-foreground'
                        } ${c.align === 'right' ? 'tabular-nums' : ''}`}
                      >
                        {c.text}
                        {c.note && (
                          <span className="block text-xs font-normal not-italic text-muted-foreground">
                            {c.note}
                          </span>
                        )}
                      </dd>
                    </React.Fragment>
                  );
                })}
              </dl>
              {no?.text && (
                <span className="sr-only">
                  {doc.header[0]} {no.text}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {doc.footer && (
        <p className="mt-3 flex justify-between gap-3 rounded-2xl bg-gray-100 px-4 py-3 text-sm font-semibold text-foreground dark:bg-white/5">
          {doc.footer.map((c, j) => (
            <span key={j} className={c.align === 'right' ? 'tabular-nums' : ''}>
              {c.text}
            </span>
          ))}
        </p>
      )}
    </>
  );
}

/** The document table on screen: full grid, grey header, merged cells, total row. */
function DocTableView({ doc }: { doc: DocTable }) {
  const sum = doc.widths?.reduce((a, b) => a + b, 0) || 0;
  const cell = (c: DocCell, i: number, footer = false) => (
    <td
      key={i}
      rowSpan={c.rowSpan}
      colSpan={c.colSpan}
      className={`border border-gray-400 px-2.5 py-1.5 align-top dark:border-gray-600 ${
        c.align === 'right'
          ? 'text-right tabular-nums'
          : c.align === 'center'
          ? 'text-center'
          : ''
      } ${c.bold || footer ? 'font-semibold' : ''} ${
        c.muted ? 'italic text-muted-foreground' : 'text-foreground'
      } ${footer ? 'bg-gray-100 dark:bg-gray-800' : ''}`}
    >
      {c.text}
      {c.note && (
        <span className="block text-xs font-normal not-italic text-muted-foreground">
          {c.note}
        </span>
      )}
    </td>
  );
  return (
    <table className="w-full border-collapse text-sm">
      {doc.widths && (
        <colgroup>
          {doc.widths.map((w, i) => (
            <col key={i} style={{ width: `${(w / sum) * 100}%` }} />
          ))}
        </colgroup>
      )}
      <thead>
        <tr>
          {doc.header.map((h, i) => (
            <th
              key={i}
              className="border border-gray-400 bg-gray-200 px-2.5 py-2 text-center font-semibold text-gray-800 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {doc.rows.map((r, i) => (
          <tr key={i}>{r.map((c, j) => cell(c, j))}</tr>
        ))}
        {doc.footer && <tr>{doc.footer.map((c, j) => cell(c, j, true))}</tr>}
      </tbody>
    </table>
  );
}
