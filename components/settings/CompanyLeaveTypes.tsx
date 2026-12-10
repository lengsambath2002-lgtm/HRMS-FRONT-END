'use client';
import React, { useEffect, useState } from 'react';
import { Button, Input, Switch } from '@nextui-org/react';
import toast from 'react-hot-toast';
import {
  CompanyLeaveType,
  errorMessage,
  listCompanyLeaveTypes,
  updateCompanyLeaveType
} from '@/backend/management';

/** The company's leave types: on/off and yearly days for new employees. */
export default function CompanyLeaveTypes() {
  const [rows, setRows] = useState<CompanyLeaveType[]>([]);
  const [days, setDays] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      const res = await listCompanyLeaveTypes();
      const list: CompanyLeaveType[] = res.data.payload || [];
      setRows(list);
      setDays(Object.fromEntries(list.map((t) => [t.id, String(t.defaultBalanceDay ?? 0)])));
      setError(null);
    } catch (e) {
      setError(errorMessage(e, 'Could not load leave types.'));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (t: CompanyLeaveType, body: { defaultBalanceDay?: number; enabled?: boolean }) => {
    setSaving(t.id);
    try {
      const res = await updateCompanyLeaveType(t.id, body);
      const list: CompanyLeaveType[] = res.data.payload || [];
      setRows(list);
      setDays(Object.fromEntries(list.map((x) => [x.id, String(x.defaultBalanceDay ?? 0)])));
      toast.success(`${t.name} saved.`);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save.'));
    } finally {
      setSaving(null);
    }
  };

  if (error) return <p className="text-sm text-red-500">{error}</p>;

  return (
    <div className="flex flex-col gap-2">
      {rows.map((t) => {
        const value = days[t.id] ?? '';
        const parsed = Number(value);
        const valid = value.trim() !== '' && !Number.isNaN(parsed) && parsed >= 0 && parsed <= 366;
        const changed = valid && parsed !== t.defaultBalanceDay;
        return (
          <div
            key={t.id}
            className="flex flex-wrap items-center gap-4 rounded-xl border px-4 py-3 dark:border-gray-700"
          >
            <Switch
              size="sm"
              isSelected={t.enabled}
              isDisabled={saving === t.id}
              onValueChange={(on) => save(t, { enabled: on })}
              aria-label={`Offer ${t.name}`}
            />
            <div className="min-w-[220px] flex-1">
              <p className={`font-semibold ${t.enabled ? '' : 'text-gray-400'}`}>{t.name}</p>
              <p className="text-xs text-gray-500">{t.description}</p>
            </div>
            <Input
              size="sm"
              type="number"
              className="w-28"
              label="Days / year"
              value={value}
              min={0}
              max={366}
              isDisabled={!t.enabled}
              isInvalid={!valid}
              onChange={(e) => setDays((d) => ({ ...d, [t.id]: e.target.value }))}
            />
            <Button
              size="sm"
              color="primary"
              className="text-white"
              isDisabled={!changed || !t.enabled}
              isLoading={saving === t.id}
              onPress={() => save(t, { defaultBalanceDay: parsed })}
            >
              Save
            </Button>
          </div>
        );
      })}
    </div>
  );
}
