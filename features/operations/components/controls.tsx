'use client';
import React, { useEffect, useState } from 'react';
import { Input, Select, SelectItem } from '@nextui-org/react';
import { SearchNormal1 } from 'iconsax-react';
import { orgTree, OrgUnit, UnitType } from '@/features/org/api/org';
import { UnitTypeIcon } from '@/features/org/components/common';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { YEARS } from '@/features/operations/components/OpsShell';
import { formatDate } from '@/lib/i18n/tableKm';

export function SearchBox({
  value,
  onChange
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const { t } = useI18n();
  return (
    <Input
      variant="bordered"
      isClearable
      aria-label={t('ops.search')}
      placeholder={t('ops.search')}
      startContent={
        <SearchNormal1
          size={16}
          color="currentColor"
          className="shrink-0 text-gray-400"
          aria-hidden
        />
      }
      type="search"
      className="w-full sm:w-60"
      value={value}
      onValueChange={onChange}
      onClear={() => onChange('')}
    />
  );
}

/** The company's active units; loaded once per page. */
export function useUnits() {
  const [units, setUnits] = useState<OrgUnit[]>([]);
  useEffect(() => {
    orgTree()
      .then((r) =>
        setUnits(
          (r.data?.payload?.units || []).filter((u: OrgUnit) => u.active)
        )
      )
      .catch(() => setUnits([]));
  }, []);
  return units;
}

/** Unit filter; the value is the unit's code ('' = all units). */
export function UnitFilter({
  units,
  value,
  onChange
}: {
  units: OrgUnit[];
  value: string;
  onChange: (code: string) => void;
}) {
  const { t } = useI18n();
  return (
    <Select
      variant="bordered"
      aria-label={t('ops.unit')}
      placeholder={t('ops.allUnits')}
      className="w-full sm:w-56"
      selectedKeys={value ? new Set([value]) : new Set()}
      onSelectionChange={(k) => onChange(String(Array.from(k)[0] ?? ''))}
      items={[{ code: '', name: t('ops.allUnits'), type: '' } as any, ...units]}
    >
      {(u: any) => (
        <SelectItem
          key={u.code}
          textValue={u.name}
          startContent={
            u.type ? (
              <UnitTypeIcon type={u.type as UnitType} size={12} boxed />
            ) : undefined
          }
        >
          {u.name}
        </SelectItem>
      )}
    </Select>
  );
}

export function YearSelect({
  value,
  onChange
}: {
  value: number;
  onChange: (y: number) => void;
}) {
  const { t } = useI18n();
  return (
    <Select
      variant="bordered"
      aria-label={t('ops.year')}
      className="w-[calc(50%-0.25rem)] sm:w-28"
      selectedKeys={new Set([String(value)])}
      onSelectionChange={(k) => {
        const v = Array.from(k)[0];
        if (v) onChange(Number(v));
      }}
    >
      {YEARS.map((y) => (
        <SelectItem key={String(y)}>{String(y)}</SelectItem>
      ))}
    </Select>
  );
}

export function MonthSelect({
  value,
  onChange
}: {
  value: number;
  onChange: (m: number) => void;
}) {
  const { t, lang } = useI18n() as any;
  const name = (m: number) =>
    formatDate(new Date(2024, m - 1, 1), lang, { month: 'long' });
  return (
    <Select
      variant="bordered"
      aria-label={t('ops.month')}
      className="w-[calc(50%-0.25rem)] sm:w-36"
      selectedKeys={new Set([String(value)])}
      onSelectionChange={(k) => {
        const v = Array.from(k)[0];
        if (v) onChange(Number(v));
      }}
    >
      {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
        <SelectItem key={String(m)} textValue={name(m)}>
          {name(m)}
        </SelectItem>
      ))}
    </Select>
  );
}
