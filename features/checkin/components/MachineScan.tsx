'use client';
import { useEffect, useMemo, useState } from 'react';
import { Switch } from '@nextui-org/react';
import toast from 'react-hot-toast';
import {
  Add,
  CloseCircle,
  Edit2,
  FingerScan,
  Key,
  Location,
  Timer1,
  Trash
} from 'iconsax-react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '@/components/ui/card';
import { cn } from '@/lib/utils';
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

  const terminalsLabel = (n: number) =>
    n === 1 ? t('ckin.scan.terminalOne') : t('ckin.scan.terminals', { n });

  const statusSwitch = (m: Machine) => (
    <div className="flex items-center gap-2">
      <Switch
        size="sm"
        color="success"
        isSelected={m.active}
        onValueChange={(v) => onToggle(m, v)}
        aria-label={`${t('ckin.scan.status')}: ${m.name}`}
      />
      <Badge tone={m.active ? 'success' : 'neutral'} nowrap>
        {m.active ? t('ckin.scan.active') : t('ckin.scan.off')}
      </Badge>
    </div>
  );

  const lastSeen = (m: Machine) =>
    m.lastSeenAt ? (
      <span className="tabular-nums">{stamp(m.lastSeenAt)}</span>
    ) : (
      <span className="text-muted-foreground">{t('ckin.never')}</span>
    );

  const address = (m: Machine) =>
    m.address ? (
      <span className="font-mono">{m.address}</span>
    ) : (
      <span className="text-muted-foreground">—</span>
    );

  const rowActions = (m: Machine, phone = false) => (
    <div
      className={cn(
        'flex items-center gap-1',
        phone ? 'flex-wrap' : 'justify-end'
      )}
    >
      <Button
        variant="secondary"
        size={phone ? 'md' : 'sm'}
        loading={testing === m.id}
        onClick={() => test(m)}
        className={phone ? 'mr-auto' : undefined}
      >
        {t('ckin.scan.test')}
      </Button>
      <IconButton
        label={t('setxCk.editMachine', { name: m.name })}
        icon={<Edit2 size={18} color="currentColor" />}
        onClick={() => onEdit(m)}
      />
      <IconButton
        label={t('setxCk.newKeyFor', { name: m.name })}
        icon={<Key size={18} color="currentColor" />}
        onClick={() => onNewKey(m)}
      />
      <IconButton
        label={t('setxCk.deleteMachine', { name: m.name })}
        variant="danger"
        icon={<Trash size={18} color="currentColor" />}
        onClick={() => onRemove(m)}
      />
    </div>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="min-w-0 flex-1">
            <CardTitle>{t('ckin.scan.title')}</CardTitle>
            <CardDescription className="mt-1 max-w-2xl">
              {t('ckin.scan.hint')}
            </CardDescription>
          </div>
          <Button variant="secondary" onClick={onAdd} className="shrink-0">
            <Add size={18} color="currentColor" />
            {t('ckin.scan.add')}
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          {!groups.length ? (
            <EmptyState
              compact
              icon={<FingerScan size={40} color="currentColor" />}
              title={t('ckin.noMachines')}
            />
          ) : (
            groups.map((g) => (
              <section
                key={g.key}
                aria-label={g.name}
                className="overflow-hidden rounded-2xl border border-border"
              >
                <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border bg-gray-50 px-4 py-3 dark:bg-white/5">
                  <Location
                    size={18}
                    color="currentColor"
                    className="shrink-0 text-muted-foreground"
                  />
                  <h4 className="text-sm font-semibold text-foreground">
                    {g.name}
                  </h4>
                  <span className="text-xs text-muted-foreground">
                    {terminalsLabel(g.machines.length)}
                  </span>
                </header>

                {/* desktop: dense table (docs/UI_REVIEW.md §3.5) */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-left dark:bg-white/5 [&:lang(en)]:uppercase">
                      <tr>
                        {[
                          t('ckin.machine'),
                          t('ckin.scan.address'),
                          t('ckin.scan.port'),
                          t('ckin.scan.status'),
                          t('ckin.scan.lastSeen')
                        ].map((h) => (
                          <th
                            key={h}
                            scope="col"
                            className="px-4 py-3 text-xs font-medium text-secondary-fg"
                          >
                            {h}
                          </th>
                        ))}
                        <th
                          scope="col"
                          className="px-4 py-3 text-right text-xs font-medium text-secondary-fg"
                        >
                          {t('setxCk.actions')}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.machines.map((m) => (
                        <tr
                          key={m.id}
                          className="border-t border-border hover:bg-gray-50 dark:hover:bg-white/5"
                        >
                          <td className="px-4 py-3">
                            <p className="font-medium text-foreground">
                              {m.name}
                            </p>
                            {m.serialNo && (
                              <p className="text-xs text-muted-foreground">
                                {m.serialNo}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-secondary-fg">
                            {address(m)}
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums text-secondary-fg">
                            {m.port || 4370}
                          </td>
                          <td className="px-4 py-3">{statusSwitch(m)}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-secondary-fg">
                            {lastSeen(m)}
                          </td>
                          <td className="px-4 py-2">{rowActions(m)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* phone: one card per terminal */}
                <ul className="divide-y divide-border md:hidden">
                  {g.machines.map((m) => (
                    <li key={m.id} className="space-y-3 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="break-words text-sm font-semibold text-foreground">
                            {m.name}
                          </p>
                          {m.serialNo && (
                            <p className="break-all text-xs text-muted-foreground">
                              {m.serialNo}
                            </p>
                          )}
                        </div>
                        {statusSwitch(m)}
                      </div>
                      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
                        <dt className="text-xs text-muted-foreground">
                          {t('ckin.scan.address')}
                        </dt>
                        <dd className="break-all text-sm text-secondary-fg">
                          {address(m)}
                          <span className="font-mono">
                            {':'}
                            {m.port || 4370}
                          </span>
                        </dd>
                        <dt className="text-xs text-muted-foreground">
                          {t('ckin.scan.lastSeen')}
                        </dt>
                        <dd className="text-sm text-secondary-fg">
                          {lastSeen(m)}
                        </dd>
                      </dl>
                      {rowActions(m, true)}
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </CardContent>
      </Card>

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
      className={cn(
        'flex cursor-pointer gap-3 rounded-2xl border p-4 transition-colors duration-150 focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 focus-within:ring-offset-background',
        mode === m
          ? 'border-primary bg-primary-soft'
          : 'border-border hover:bg-gray-50 dark:hover:bg-white/5'
      )}
    >
      <input
        type="radio"
        name="machine-sync"
        checked={mode === m}
        onChange={() => setMode(m)}
        className="mt-0.5 h-5 w-5 shrink-0 accent-primary focus-visible:outline-none"
      />
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            'block text-sm text-foreground',
            mode === m ? 'font-semibold' : 'font-medium'
          )}
        >
          {title}
        </span>
        {body}
      </span>
    </label>
  );

  return (
    <Card>
      <CardHeader>
        <div className="flex min-w-0 flex-1 gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <Timer1 size={20} color="currentColor" />
          </span>
          <div className="min-w-0">
            <CardTitle>{t('ckin.scan.syncTitle')}</CardTitle>
            <CardDescription className="mt-1">
              {t('ckin.scan.syncHint')}
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div
          role="radiogroup"
          aria-label={t('ckin.scan.syncTitle')}
          className="grid gap-2 lg:grid-cols-2"
        >
          {option(
            'AUTO',
            t('ckin.scan.auto'),
            <span className="mt-1 block text-sm text-muted-foreground">
              {t('ckin.scan.autoHint')}
            </span>
          )}
          {option(
            'CUSTOM',
            t('ckin.scan.custom'),
            <span className="mt-1 block text-sm text-muted-foreground">
              {t('ckin.scan.customHint')}
            </span>
          )}
        </div>

        {mode === 'CUSTOM' && (
          <div className="space-y-4 rounded-2xl bg-gray-50 p-4 dark:bg-white/5">
            <div>
              <p
                id="machine-sync-times"
                className="mb-2 text-xs font-medium text-secondary-fg"
              >
                {t('ckin.scan.times')}
              </p>
              <div
                className="flex flex-wrap items-center gap-2"
                aria-labelledby="machine-sync-times"
                role="group"
              >
                {times.map((x) => (
                  <span
                    key={x}
                    className="inline-flex h-10 items-center gap-1 rounded-full border border-border bg-background pl-3 pr-0.5 font-mono text-sm tabular-nums text-foreground"
                  >
                    {x}
                    <IconButton
                      size="sm"
                      tooltip={false}
                      label={t('ckin.scan.removeTime', { time: x })}
                      icon={<CloseCircle size={18} color="currentColor" />}
                      onClick={() => setTimes(times.filter((y) => y !== x))}
                      className="rounded-full text-muted-foreground hover:text-danger-text"
                    />
                  </span>
                ))}
                <input
                  type="time"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  aria-label={t('ckin.scan.addTime')}
                  className="h-10 rounded-lg border border-input bg-background px-3 text-sm tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                />
                <Button variant="secondary" onClick={addTime}>
                  <Add size={18} color="currentColor" />
                  {t('ckin.scan.addTime')}
                </Button>
              </div>
            </div>
            <div>
              <p
                id="machine-sync-days"
                className="mb-2 text-xs font-medium text-secondary-fg"
              >
                {t('ckin.scan.days')}
              </p>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-labelledby="machine-sync-days"
              >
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
                      className={cn(
                        'h-10 min-w-12 rounded-lg px-3 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
                        on
                          ? 'bg-primary font-semibold text-primary-foreground hover:bg-primary-hover'
                          : 'border border-input bg-background font-medium text-secondary-fg hover:bg-gray-50 dark:hover:bg-white/5'
                      )}
                    >
                      {t(`ckin.scan.day.${d}`)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </CardContent>

      <CardFooter className="justify-end">
        <Button disabled={!changed} loading={saving} onClick={save}>
          {t('ckin.save')}
        </Button>
      </CardFooter>
    </Card>
  );
}
