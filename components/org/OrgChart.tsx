'use client';
import React, { useEffect, useState } from 'react';
import { Button, Spinner, Switch } from '@nextui-org/react';
import { Add, Buildings2, Minus, Refresh2 } from 'iconsax-react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/backend/management';
import { ChartNode, data, orgChart, UNIT_ACCENT } from '@/backend/org';
import { EmptyState, PersonAvatar, UnitTypeBadge } from './common';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const CHART_CSS = `
        .org-chart ul.oc-children {
          display: flex;
          justify-content: center;
          padding-top: 24px;
          position: relative;
        }
        .org-chart ul.oc-children::before {
          content: '';
          position: absolute;
          top: 0;
          left: 50%;
          height: 24px;
          border-left: 2px solid #d1d5db;
        }
        .org-chart li.oc-node {
          list-style: none;
          position: relative;
          padding: 24px 8px 0;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .org-chart li.oc-node::before,
        .org-chart li.oc-node::after {
          content: '';
          position: absolute;
          top: 0;
          right: 50%;
          width: 50%;
          height: 24px;
          border-top: 2px solid #d1d5db;
        }
        .org-chart li.oc-node::after {
          right: auto;
          left: 50%;
          border-left: 2px solid #d1d5db;
        }
        .org-chart li.oc-node:only-child::before,
        .org-chart li.oc-node:only-child::after {
          display: none;
        }
        .org-chart li.oc-node:only-child {
          padding-top: 0;
        }
        .org-chart li.oc-node:first-child::before,
        .org-chart li.oc-node:last-child::after {
          border: 0 none;
        }
        .org-chart li.oc-node:last-child::before {
          border-right: 2px solid #d1d5db;
          border-radius: 0 6px 0 0;
        }
        .org-chart li.oc-node:first-child::after {
          border-radius: 6px 0 0 0;
        }
      `;

/** Top-down org chart of units with their heads (and people). */
export default function OrgChart() {
  const { t } = useI18n();
  const [chart, setChart] = useState<{ company: { name: string }; units: ChartNode[] } | null>(null);
  const [withMembers, setWithMembers] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [collapsed, setCollapsed] = useState<Set<number>>(new Set());

  useEffect(() => {
    setChart(null);
    orgChart(withMembers)
      .then((r) => {
        const c = data<{ company: { name: string }; units: ChartNode[] }>(r);
        setChart(c);
        // start with three levels open so wide groups stay readable
        const deep = new Set<number>();
        const walk = (n: ChartNode, depth: number) => {
          if (depth >= 2 && n.children.length) deep.add(n.id);
          n.children.forEach((k) => walk(k, depth + 1));
        };
        c.units.forEach((u) => walk(u, 0));
        setCollapsed((prev) => (prev.size ? prev : deep));
      })
      .catch((e) => toast.error(errorMessage(e, 'Could not load the chart.')));
  }, [withMembers]);

  const toggle = (id: number) =>
    setCollapsed((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  return (
    <div className="rounded-2xl border border-gray-100 bg-white shadow-sm dark:border-gray-800 dark:bg-gray-900">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3 dark:border-gray-800">
        <Switch size="sm" isSelected={withMembers} onValueChange={setWithMembers}>
          <span className="text-sm">{t('org.showPeople')}</span>
        </Switch>
        <div className="flex items-center gap-1">
          <Button isIconOnly size="sm" variant="flat" aria-label="Zoom out" onPress={() => setZoom((z) => Math.max(0.4, z - 0.1))}>
            <Minus size="16" color="#374151" />
          </Button>
          <span className="w-12 text-center text-xs text-gray-500">{Math.round(zoom * 100)}%</span>
          <Button isIconOnly size="sm" variant="flat" aria-label="Zoom in" onPress={() => setZoom((z) => Math.min(1.6, z + 0.1))}>
            <Add size="16" color="#374151" />
          </Button>
          <Button isIconOnly size="sm" variant="flat" aria-label="Reset" onPress={() => { setZoom(1); setCollapsed(new Set()); }}>
            <Refresh2 size="16" color="#374151" />
          </Button>
        </div>
      </div>
      <div className="overflow-auto p-6" style={{ maxHeight: 'calc(100vh - 260px)' }}>
        {!chart ? (
          <div className="flex justify-center py-20">
            <Spinner />
          </div>
        ) : chart.units.length === 0 ? (
          <EmptyState title={t('org.noUnits')} hint={t('org.chartEmptyHint')} />
        ) : (
          <div style={{ zoom }} className="mx-auto w-max">
            <div className="org-chart flex flex-col items-center">
              <div className="flex items-center gap-2 rounded-xl bg-[#596AF4] px-5 py-3 text-white shadow">
                <Buildings2 size="20" color="#fff" variant="Bold" />
                <span className="font-semibold">{chart.company.name}</span>
              </div>
              <ul className="oc-children">
                {chart.units.map((u) => (
                  <Branch key={u.id} node={u} collapsed={collapsed} toggle={toggle} withMembers={withMembers} />
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
      <style dangerouslySetInnerHTML={{ __html: CHART_CSS }} />
    </div>
  );
}

function Branch({
  node,
  collapsed,
  toggle,
  withMembers
}: {
  node: ChartNode;
  collapsed: Set<number>;
  toggle: (id: number) => void;
  withMembers: boolean;
}) {
  const { t } = useI18n();
  const closed = collapsed.has(node.id);
  return (
    <li className="oc-node">
      <div
        className="w-56 rounded-xl border border-gray-100 bg-white text-left shadow-sm dark:border-gray-700 dark:bg-gray-900"
        style={{ borderTop: `4px solid ${UNIT_ACCENT[node.type]}` }}
      >
        <div className="px-3 pb-2 pt-2.5">
          <div className="flex items-center justify-between gap-2">
            <UnitTypeBadge type={node.type} label={node.typeLabel} />
            <span className="text-[11px] text-gray-400">{t('org.ppl', { n: node.memberCount })}</span>
          </div>
          <p className="mt-1 truncate font-semibold text-gray-800 dark:text-white" title={node.name}>
            {node.name}
          </p>
          <div className="mt-2 flex items-center gap-2">
            {node.head ? (
              <>
                <PersonAvatar name={node.head.name} photo={node.head.photo} size={28} />
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-gray-700 dark:text-gray-200">{node.head.name}</p>
                  <p className="truncate text-[10px] text-gray-400">{node.head.position || t('org.head')}</p>
                </div>
              </>
            ) : (
              <p className="text-xs text-amber-600">{t('org.noHead')}</p>
            )}
          </div>
          {withMembers && node.members && node.members.length > 0 && (
            <div className="mt-2 border-t border-gray-50 pt-2 dark:border-gray-800">
              {node.members.slice(0, 6).map((m) => (
                <div key={m.id} className="flex items-center gap-1.5 py-0.5">
                  <PersonAvatar name={m.name} photo={m.photo} size={18} />
                  <span className="truncate text-[11px] text-gray-600 dark:text-gray-300">{m.name}</span>
                </div>
              ))}
              {node.members.length > 6 && <p className="text-[10px] text-gray-400">{t('org.moreN', { n: node.members.length - 6 })}</p>}
            </div>
          )}
        </div>
        {node.children.length > 0 && (
          <button
            type="button"
            onClick={() => toggle(node.id)}
            className="w-full rounded-b-xl border-t border-gray-50 py-1 text-[11px] text-[#596AF4] hover:bg-[#F5F8FF] dark:border-gray-800"
          >
            {closed ? t('org.showSub', { n: node.children.length }) : t('org.hideSub')}
          </button>
        )}
      </div>
      {!closed && node.children.length > 0 && (
        <ul className="oc-children">
          {node.children.map((c) => (
            <Branch key={c.id} node={c} collapsed={collapsed} toggle={toggle} withMembers={withMembers} />
          ))}
        </ul>
      )}
    </li>
  );
}
