'use client';
import React, { useEffect, useMemo, useState } from 'react';
import { Autocomplete, AutocompleteItem } from '@nextui-org/react';
import {
  initials,
  OrgUnit,
  Person,
  UNIT_ACCENT,
  UNIT_COLORS,
  UnitType
} from '@/features/org/api/org';
import {
  Briefcase,
  Building3,
  Building4,
  Buildings,
  Category2,
  Component,
  Layer,
  Location,
  People
} from 'iconsax-react';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const AVATAR_COLORS = [
  '#596AF4',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#14B8A6'
];

/** Round photo, or initials on a colour picked from the name. */
export function PersonAvatar({
  name,
  photo,
  size = 32
}: {
  name?: string | null;
  photo?: string | null;
  size?: number;
}) {
  const [broken, setBroken] = useState(false);
  const color =
    AVATAR_COLORS[
      (name || '').split('').reduce((a, c) => a + c.charCodeAt(0), 0) %
        AVATAR_COLORS.length
    ];
  if (photo && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo}
        alt={name || ''}
        onError={() => setBroken(true)}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{
        width: size,
        height: size,
        background: color,
        fontSize: Math.max(10, size * 0.38)
      }}
    >
      {initials(name)}
    </span>
  );
}

/** One icon per unit type, from the widest (a group of companies) to the narrowest (a team). */
export const UNIT_ICONS: Record<UnitType, React.ComponentType<any>> = {
  GROUP: Buildings,
  COMPANY: Building4,
  SUBSIDIARY: Building3,
  BRANCH: Location,
  BUSINESS_UNIT: Briefcase,
  DIVISION: Layer,
  DEPARTMENT: Category2,
  SECTION: Component,
  TEAM: People
};

/**
 * The unit type's icon in its colour. {@code boxed} puts it on a soft tile of the same colour
 * (used where the icon stands alone, like the tree and the type picker).
 */
export function UnitTypeIcon({
  type,
  size = 16,
  boxed
}: {
  type: UnitType;
  size?: number;
  boxed?: boolean;
}) {
  const Icon = UNIT_ICONS[type] || Category2;
  const color = UNIT_ACCENT[type] || '#6B7280';
  if (!boxed) return <Icon size={size} color={color} variant="Bold" />;
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-md"
      style={{ width: size + 10, height: size + 10, background: `${color}1A` }}
    >
      <Icon size={size} color={color} variant="Bold" />
    </span>
  );
}

export function UnitTypeBadge({
  type,
  label
}: {
  type: UnitType;
  label?: string;
}) {
  const { t } = useI18n();
  const key = `org.type.${type}`;
  const text = t(key);
  const Icon = UNIT_ICONS[type];
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${UNIT_COLORS[type]}`}
    >
      {Icon && <Icon size={11} color="currentColor" variant="Bold" />}
      {text !== key ? text : label || type.replace('_', ' ')}
    </span>
  );
}

/** Pick one employee by name (search). */
export function PersonPicker({
  people,
  value,
  onChange,
  label,
  placeholder,
  excludeIds = [],
  isRequired
}: {
  people: Person[];
  value: number | null;
  onChange: (id: number | null) => void;
  label?: string;
  placeholder?: string;
  excludeIds?: number[];
  isRequired?: boolean;
}) {
  const { t } = useI18n();
  const items = useMemo(
    () => people.filter((p) => !excludeIds.includes(p.id)),
    [people, excludeIds]
  );
  return (
    <Autocomplete
      label={label ?? t('org.employee')}
      placeholder={placeholder ?? t('org.searchByName')}
      isRequired={isRequired}
      selectedKey={value ? String(value) : null}
      onSelectionChange={(k) => onChange(k ? Number(k) : null)}
      defaultItems={items}
    >
      {(p) => (
        <AutocompleteItem key={String(p.id)} textValue={p.name}>
          <div className="flex items-center gap-2">
            <PersonAvatar name={p.name} photo={p.photo} size={24} />
            <div className="min-w-0">
              <p className="truncate text-sm">{p.name}</p>
              <p className="truncate text-[11px] text-gray-500">
                {[p.position, p.unitName].filter(Boolean).join(' · ') ||
                  p.loginId}
              </p>
            </div>
          </div>
        </AutocompleteItem>
      )}
    </Autocomplete>
  );
}

/** Pick a unit; options show the full path. */
export function UnitPicker({
  units,
  value,
  onChange,
  label,
  allowNone,
  noneLabel: noneLabelProp,
  excludeIds = [],
  isRequired
}: {
  units: OrgUnit[];
  value: number | null;
  onChange: (id: number | null) => void;
  label?: string;
  allowNone?: boolean;
  noneLabel?: string;
  excludeIds?: number[];
  isRequired?: boolean;
}) {
  const { t } = useI18n();
  const noneLabel = noneLabelProp ?? t('org.none');
  const items = useMemo(() => {
    const list = units
      .filter((u) => !excludeIds.includes(u.id))
      .map((u) => ({
        key: String(u.id),
        name: u.name,
        path: u.path,
        type: u.type
      }))
      .sort((a, b) => (a.path || '').localeCompare(b.path || ''));
    return allowNone
      ? [{ key: 'none', name: noneLabel, path: '', type: null as any }, ...list]
      : list;
  }, [units, excludeIds, allowNone, noneLabel]);
  return (
    <Autocomplete
      label={label ?? t('org.unit')}
      isRequired={isRequired}
      selectedKey={value ? String(value) : allowNone ? 'none' : null}
      onSelectionChange={(k) => onChange(!k || k === 'none' ? null : Number(k))}
      defaultItems={items}
    >
      {(u) => (
        <AutocompleteItem key={u.key} textValue={u.name}>
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm">{u.name}</p>
              {u.path && u.path !== u.name && (
                <p className="truncate text-[11px] text-gray-500">{u.path}</p>
              )}
            </div>
            {u.type && <UnitTypeBadge type={u.type} />}
          </div>
        </AutocompleteItem>
      )}
    </Autocomplete>
  );
}

/** Loads a list once (and on reload()). */
export function useLoad<T>(loader: () => Promise<T>, deps: any[] = []) {
  const [value, setValue] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loader()
      .then((v) => !cancelled && setValue(v))
      .catch(() => !cancelled && setValue(null))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);
  return { value, loading, reload: () => setTick((t) => t + 1), setValue };
}

export function EmptyState({
  title,
  hint,
  icon
}: {
  title: string;
  hint?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-gray-200 px-6 py-10 text-center">
      {icon}
      <p className="text-sm font-medium text-gray-600">{title}</p>
      {hint && <p className="max-w-sm text-xs text-gray-400">{hint}</p>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  tone = 'default',
  onClick
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: 'default' | 'warn';
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`flex h-full flex-col items-start justify-start rounded-2xl border bg-white p-4 text-left shadow-sm transition dark:bg-gray-900 ${
        onClick ? 'hover:border-[#596AF4] hover:shadow' : 'cursor-default'
      } ${
        tone === 'warn'
          ? 'border-amber-200'
          : 'border-gray-100 dark:border-gray-800'
      }`}
    >
      <p className="text-xs font-medium text-gray-500">{label}</p>
      <p
        className={`mt-1 text-2xl font-bold ${
          tone === 'warn' ? 'text-amber-600' : 'text-gray-800 dark:text-white'
        }`}
      >
        {value}
      </p>
      {hint && <p className="mt-0.5 text-[11px] text-gray-400">{hint}</p>}
    </button>
  );
}
