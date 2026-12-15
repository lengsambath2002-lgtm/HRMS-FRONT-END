'use client';
import { useEffect, useMemo, useState } from 'react';
import { Button, Switch } from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Add, Edit2, Key, Location, Timer1, Trash } from 'iconsax-react';
import {
  CheckInSetup,
  Machine,
  MachineSync,
  saveMachineSync,
  testMachine
} from '@/features/checkin/api/checkin';
import { errorMessage } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const pad = (n: number) => String(n).padStart(2, '0');
/** yyyy-MM-dd HH:mm, as on the terminals' own screens */
const stamp = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
};

/**
 * Machine Scan: the biometric terminals attendance scans are read from, grouped by site, with their
 * network address (DHCP-assigned, so HR keeps it up to date), and when they are read.
 */
export default function MachineScan({
  setup,
  onChanged,
  onAdd,
  onEdit,
  onNewKey,
  onRemove,
  onToggle
}: {
  setup: CheckInSetup;
  onChanged: () => void;
  onAdd: () => void;
  onEdit: (m: Machine) => void;
  onNewKey: (m: Machine) => void;
  onRemove: (m: Machine) => void;
  onToggle: (m: Machine, active: boolean) => void;
}) {
  const { t } = useI18n();
  const [testing, setTesting] = useState<number | null>(null);

  // one group per site, in the order of the sites; machines without a site last
  const groups = useMemo(() => {
    const out: { key: string; name: string; machines: Machine[] }[] = [];
    for (const l of setup.locations) {
      const list = setup.machines.filter((m) => m.locationId === l.id);
      if (list.length)
        out.push({ key: `l${l.id}`, name: l.name, machines: list });
    }
    const known = new Set(setup.locations.map((l) => l.id));
    const rest = setup.machines.filter(
      (m) => m.locationId == null || !known.has(m.locationId)
    );
    if (rest.length)
      out.push({ key: 'none', name: t('ckin.scan.noSite'), machines: rest });
    return out;
  }, [setup, t]);

  const test = async (m: Machine) => {
    if (!m.address) {
      toast.error(t('ckin.scan.needAddress'));
      onEdit(m);
      return;
    }
    setTesting(m.id);
    try {
      const r = (await testMachine(m.id)).data?.payload;
      if (r?.reachable)
        toast.success(
          t('ckin.scan.reachable', { name: m.name, ms: r.ms ?? 0 })
        );
      else
        toast.error(
          `${t('ckin.scan.unreachable', {
            name: m.name,
            address: `${m.address}:${m.port || 4370}`
          })} ${r?.message || ''}`
        );
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setTesting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="mb-3 flex items-start justify-between gap-4">
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">
              {t('ckin.scan.title')}
            </p>
            <p className="max-w-2xl text-xs leading-relaxed text-slate-500 dark:text-gray-400">
              {t('ckin.scan.hint')}
            </p>
          </div>
          <Button
            size="sm"
            variant="flat"
            color="primary"
            startContent={<Add size={16} color="currentColor" />}
            onPress={onAdd}
          >
            {t('ckin.scan.add')}
          </Button>
        </div>

        {!groups.length ? (
          <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500 dark:border-gray-700 dark:text-gray-400">
            {t('ckin.noMachines')}
          </div>
        ) : (
          <div className="space-y-4">
            {groups.map((g) => (
              <section
                key={g.key}
                className="overflow-hidden rounded-2xl border border-slate-200 dark:border-gray-800"
              >
                <header className="flex items-center gap-2 bg-slate-50 px-4 py-2.5 dark:bg-gray-800/60">
                  <Location size={16} color="#64748B" />
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {g.name}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-gray-400">
                    {g.machines.length === 1
                      ? t('ckin.scan.terminalOne')
                      : t('ckin.scan.terminals', { n: g.machines.length })}
                  </span>
                </header>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs uppercase tracking-wide text-slate-500 dark:text-gray-400">
                      <tr className="border-t border-slate-100 dark:border-gray-800">
                        <th className="px-4 py-2 font-medium">
                          {t('ckin.machine')}
                        </th>
                        <th className="px-4 py-2 font-medium">
                          {t('ckin.scan.address')}
                        </th>
                        <th className="px-4 py-2 font-medium">
                          {t('ckin.scan.port')}
                        </th>
                        <th className="px-4 py-2 font-medium">
                          {t('ckin.scan.status')}
                        </th>
                        <th className="px-4 py-2 font-medium">
                          {t('ckin.scan.lastSeen')}
                        </th>
                        <th className="px-4 py-2 text-right font-medium">
                          {t('ckin.edit')}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.machines.map((m) => (
                        <tr
                          key={m.id}
                          className="border-t border-slate-100 dark:border-gray-800"
                        >
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900 dark:text-white">
                              {m.name}
                            </p>
                            {m.serialNo && (
                              <p className="text-xs text-slate-500 dark:text-gray-400">
                                {m.serialNo}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-[13px] text-slate-700 dark:text-gray-200">
                            {m.address || (
                              <span className="font-sans text-slate-400">
                                —
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-mono text-[13px] text-slate-700 dark:text-gray-200">
                            {m.port || 4370}
                          </td>
                          <td className="px-4 py-3">
                            <label className="flex items-center gap-2">
                              <Switch
                                size="sm"
                                color="success"
                                isSelected={m.active}
                                onValueChange={(v) => onToggle(m, v)}
                                aria-label={t('ckin.scan.status')}
                              />
                              <span
                                className={
                                  m.active
                                    ? 'text-xs font-medium text-emerald-600'
                                    : 'text-xs text-slate-400'
                                }
                              >
                                {m.active
                                  ? t('ckin.scan.active')
                                  : t('ckin.scan.off')}
                              </span>
                            </label>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-600 dark:text-gray-300">
                            {m.lastSeenAt ? (
                              stamp(m.lastSeenAt)
                            ) : (
                              <span className="text-slate-400">
                                {t('ckin.never')}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant="flat"
                                isLoading={testing === m.id}
                                onPress={() => test(m)}
                              >
                                {t('ckin.scan.test')}
                              </Button>
                              <Button
                                size="sm"
                                variant="light"
                                isIconOnly
                                aria-label={t('ckin.edit')}
                                onPress={() => onEdit(m)}
                              >
                                <Edit2 size={16} color="currentColor" />
                              </Button>
                              <Button
                                size="sm"
                                variant="light"
                                isIconOnly
                                aria-label={t('ckin.newKey')}
                                onPress={() => onNewKey(m)}
                              >
                                <Key size={16} color="currentColor" />
                              </Button>
                              <Button
                                size="sm"
                                variant="light"
                                color="danger"
                                isIconOnly
                                aria-label={t('ckin.delete')}
                                onPress={() => onRemove(m)}
                              >
                                <Trash size={16} color="currentColor" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )}
      </div>

      <SyncSchedule value={setup.machineSync} onSaved={onChanged} />
    </div>
  );
}

/** Sync schedule: the default reads, or custom times on chosen days. */
function SyncSchedule({
  value,
  onSaved
}: {
  value?: MachineSync;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'AUTO' | 'CUSTOM'>('AUTO');
  const [times, setTimes] = useState<string[]>([]);
  const [days, setDays] = useState<string[]>([]);
  const [draft, setDraft] = useState('08:00');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMode(value?.mode || 'AUTO');
    setTimes(value?.times || []);
    setDays(value?.days?.length ? value.days : DAYS.slice(0, 5));
  }, [value]);

  const changed =
    mode !== (value?.mode || 'AUTO') ||
    (mode === 'CUSTOM' &&
      (times.join() !== (value?.times || []).join() ||
        days.join() !== (value?.days || []).join()));

  const addTime = () => {
    if (!/^\d{2}:\d{2}$/.test(draft) || times.includes(draft)) return;
    setTimes([...times, draft].sort());
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveMachineSync({ mode, times, days });
      toast.success(t('ckin.scan.syncSaved'));
      onSaved();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const option = (
    m: 'AUTO' | 'CUSTOM',
    title: string,
    body: React.ReactNode
  ) => (
    <label
      className={`flex cursor-pointer gap-3 rounded-xl border p-4 transition ${
        mode === m
          ? 'border-indigo-300 bg-indigo-50/50 dark:border-indigo-500/40 dark:bg-indigo-500/10'
          : 'border-slate-200 hover:bg-slate-50 dark:border-gray-800 dark:hover:bg-gray-800/40'
      }`}
    >
      <input
        type="radio"
        name="machine-sync"
        checked={mode === m}
        onChange={() => setMode(m)}
        className="mt-1 h-4 w-4 accent-indigo-600"
      />
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-slate-900 dark:text-white">
          {title}
        </span>
        {body}
      </span>
    </label>
  );

  return (
    <section className="rounded-2xl border border-slate-200 p-4 dark:border-gray-800">
      <div className="mb-3 flex items-start justify-between gap-4">
        <div className="flex gap-2">
          <Timer1 size={18} color="#64748B" className="mt-0.5" />
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">
              {t('ckin.scan.syncTitle')}
            </p>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {t('ckin.scan.syncHint')}
            </p>
          </div>
        </div>
        <Button
          size="sm"
          color="primary"
          className="bg-indigo-600"
          isDisabled={!changed}
          isLoading={saving}
          onPress={save}
        >
          {t('ckin.save')}
        </Button>
      </div>

      <div className="space-y-2">
        {option(
          'AUTO',
          t('ckin.scan.auto'),
          <span className="mt-1 block text-xs leading-relaxed text-slate-500 dark:text-gray-400">
            {t('ckin.scan.autoHint')}
          </span>
        )}
        {option(
          'CUSTOM',
          t('ckin.scan.custom'),
          <span className="mt-1 block text-xs leading-relaxed text-slate-500 dark:text-gray-400">
            {t('ckin.scan.customHint')}
          </span>
        )}
      </div>

      {mode === 'CUSTOM' && (
        <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4 dark:bg-gray-800/40">
          <div>
            <p className="mb-2 text-xs font-medium text-slate-600 dark:text-gray-300">
              {t('ckin.scan.times')}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {times.map((x) => (
                <span
                  key={x}
                  className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 font-mono text-xs shadow-sm dark:bg-gray-900"
                >
                  {x}
                  <button
                    type="button"
                    onClick={() => setTimes(times.filter((y) => y !== x))}
                    aria-label={t('ckin.scan.removeTime', { time: x })}
                    className="text-slate-400 hover:text-red-600"
                  >
                    ×
                  </button>
                </span>
              ))}
              <input
                type="time"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                aria-label={t('ckin.scan.addTime')}
                className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs dark:border-gray-700 dark:bg-gray-900"
              />
              <Button size="sm" variant="flat" onPress={addTime}>
                {t('ckin.scan.addTime')}
              </Button>
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-medium text-slate-600 dark:text-gray-300">
              {t('ckin.scan.days')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((d) => {
                const on = days.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      setDays(
                        on
                          ? days.filter((x) => x !== d)
                          : DAYS.filter((x) => x === d || days.includes(x))
                      )
                    }
                    className={`h-8 min-w-[44px] rounded-lg px-2 text-xs font-medium ${
                      on
                        ? 'bg-indigo-600 text-white'
                        : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-gray-900 dark:text-gray-300 dark:ring-gray-700'
                    }`}
                  >
                    {t(`ckin.scan.day.${d}`)}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
