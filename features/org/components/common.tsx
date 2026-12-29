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
import type { Announcements, ScreenReaderInstructions } from '@dnd-kit/core';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** Avatar palette (data palette): every colour keeps white initials at 4.5:1 or more. */
const AVATAR_COLORS = [
  '#4F46E5',
  '#0369A1',
  '#047857',
  '#B45309',
  '#DC2626',
  '#7C3AED',
  '#DB2777',
  '#0F766E'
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
        fontSize: Math.max(12, size * 0.38)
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
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${UNIT_COLORS[type]}`}
    >
      {Icon && <Icon size={12} color="currentColor" variant="Bold" />}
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
              <p className="truncate text-xs text-muted-foreground">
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
                <p className="truncate text-xs text-muted-foreground">
                  {u.path}
                </p>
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

/** The shared empty state (kept here so existing org imports keep working). */
export { EmptyState } from '@/components/ui/empty-state';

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
      className={`flex h-full flex-col items-start justify-start rounded-2xl border bg-background p-4 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
        onClick ? 'hover:border-primary hover:shadow-sm' : 'cursor-default'
      } ${
        tone === 'warn'
          ? 'border-amber-200 dark:border-amber-500/40'
          : 'border-border'
      }`}
    >
      <p className="text-sm font-medium text-muted-foreground">{label}</p>
      <p
        className={`mt-1 text-2xl font-bold tabular-nums ${
          tone === 'warn' ? 'text-warning-text' : 'text-foreground'
        }`}
      >
        {value}
      </p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </button>
  );
}

/**
 * Translated screen-reader text for the org drag-and-drop (pointer and keyboard). Pass the result as
 * DndContext `accessibility`. `nameOf` turns a drag id ("unit:3", "person:7", "root") into a name.
 */
export function useOrgDndA11y(nameOf: (id: string) => string): {
  announcements: Announcements;
  screenReaderInstructions: ScreenReaderInstructions;
} {
  const { t } = useI18n();
  return useMemo(
    () => ({
      screenReaderInstructions: { draggable: t('empxOrg.dnd.instructions') },
      announcements: {
        onDragStart: ({ active }) =>
          t('empxOrg.dnd.pickedUp', { name: nameOf(String(active.id)) }),
        onDragOver: ({ active, over }) =>
          over
            ? t('empxOrg.dnd.over', {
                name: nameOf(String(active.id)),
                target: nameOf(String(over.id))
              })
            : t('empxOrg.dnd.notOver', { name: nameOf(String(active.id)) }),
        onDragEnd: ({ active, over }) =>
          over
            ? t('empxOrg.dnd.dropped', {
                name: nameOf(String(active.id)),
                target: nameOf(String(over.id))
              })
            : t('empxOrg.dnd.droppedNowhere', {
                name: nameOf(String(active.id))
              }),
        onDragCancel: ({ active }) =>
          t('empxOrg.dnd.cancelled', { name: nameOf(String(active.id)) })
      }
    }),
    [t, nameOf]
  );
}
