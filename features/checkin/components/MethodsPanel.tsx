'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useState } from 'react';
import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Switch
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import {
  Add,
  Copy,
  Edit2,
  FingerScan,
  Key,
  Mobile,
  ScanBarcode,
  Trash
} from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  CheckInMethod,
  CheckInSetup,
  deleteMachine,
  Machine,
  machinePunchUrl,
  rotateMachineKey,
  saveCheckInMethods,
  saveMachine
} from '@/features/checkin/api/checkin';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading, PanelSkeleton } from '@/components/ui/skeletons';
import { formatDateTime } from '@/lib/i18n/tableKm';

const METHOD_META: Record<
  CheckInMethod,
  { icon: any; color: string; bg: string }
> = {
  MOBILE: {
    icon: Mobile,
    color: '#4F46E5',
    bg: 'bg-indigo-50 dark:bg-indigo-500/15'
  },
  QR: {
    icon: ScanBarcode,
    color: '#0891B2',
    bg: 'bg-cyan-50 dark:bg-cyan-500/15'
  },
  MACHINE: {
    icon: FingerScan,
    color: '#D97706',
    bg: 'bg-amber-50 dark:bg-amber-500/15'
  }
};

const copy = (text: string, done: string) => {
  navigator.clipboard
    ?.writeText(text)
    .then(() => toast.success(done))
    .catch(() => undefined);
};

/** Which ways of checking in the company allows, and its scanning machines. */
export function MethodsPanel({
  setup,
  onChanged,
  onAddMachine,
  onEditMachine
}: {
  setup: CheckInSetup | null;
  onChanged: () => void;
  onAddMachine: () => void;
  onEditMachine: (m: Machine) => void;
}) {
  const { t, lang } = useI18n();
  const [busy, setBusy] = useState<CheckInMethod | null>(null);
  const [revealed, setRevealed] = useState<Machine | null>(null);
  // while loading: the three method cards, then the machines list
  if (!setup)
    return (
      <Loading className="space-y-6">
        <div className="grid gap-3 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="rounded-2xl border border-slate-200 p-4 dark:border-gray-800"
            >
              <div className="flex items-start justify-between gap-3">
                <Skeleton className="h-10 w-10 rounded-xl" />
                <Skeleton className="h-5 w-10 rounded-full" />
              </div>
              <Skeleton className="mt-3 h-4 w-1/2" />
              <Skeleton className="mt-2 h-3 w-full" />
              <Skeleton className="mt-1.5 h-3 w-3/4" />
            </div>
          ))}
        </div>
        <PanelSkeleton rows={2} />
      </Loading>
    );

  const toggle = async (m: CheckInMethod, on: boolean) => {
    const next = on
      ? Array.from(new Set([...setup.methods, m]))
      : setup.methods.filter((x) => x !== m);
    setBusy(m);
    try {
      await saveCheckInMethods(next as CheckInMethod[]);
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };
  const activeLocations = setup.locations.filter((l) => l.active).length;
  const locName = (id?: number | null) =>
    setup.locations.find((l) => l.id === id)?.name;

  const toggleMachine = async (m: Machine, active: boolean) => {
    try {
      await saveMachine({ ...m, active });
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const newKey = async (m: Machine) => {
    if (!(await confirmAction(t('ckin.newKeyConfirm', { name: m.name }))))
      return;
    try {
      const r = await rotateMachineKey(m.id);
      setRevealed(r.data.payload);
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const remove = async (m: Machine) => {
    if (
      !(await confirmAction(t('ckin.deleteMachineConfirm', { name: m.name })))
    )
      return;
    try {
      await deleteMachine(m.id);
      toast.success(t('ckin.machineDeleted'));
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-3 md:grid-cols-3">
        {(['MOBILE', 'QR', 'MACHINE'] as CheckInMethod[]).map((m) => {
          const meta = METHOD_META[m];
          const Icon = meta.icon;
          const on = setup.methods.includes(m);
          const needsLocation = m !== 'MACHINE' && on && activeLocations === 0;
          return (
            <div
              key={m}
              className={`rounded-2xl border p-4 transition ${
                on
                  ? 'border-indigo-200 bg-white shadow-sm dark:border-indigo-500/40 dark:bg-gray-900'
                  : 'border-slate-200 bg-slate-50/60 dark:border-gray-800 dark:bg-gray-800/40'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${meta.bg}`}
                >
                  <Icon size={20} variant="Bold" color={meta.color} />
                </span>
                <Switch
                  size="sm"
                  color="success"
                  isSelected={on}
                  isDisabled={busy !== null}
                  onValueChange={(v) => toggle(m, v)}
                  aria-label={t(`ckin.method.${m}`)}
                />
              </div>
              <p className="mt-3 font-semibold text-slate-900 dark:text-white">
                {t(`ckin.method.${m}`)}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-gray-400">
                {t(`ckin.methodHint.${m}`)}
              </p>
              {needsLocation && (
                <p className="mt-2 text-xs font-medium text-amber-600 dark:text-amber-300">
                  {t('ckin.needsLocation')}
                </p>
              )}
            </div>
          );
        })}
      </div>

      <div>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">
              {t('ckin.machines')}
            </p>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              {t('ckin.machinesHint')}
            </p>
          </div>
          <Button
            size="sm"
            variant="flat"
            color="primary"
            startContent={<Add size={16} color="currentColor" />}
            onPress={onAddMachine}
          >
            {t('ckin.addMachine')}
          </Button>
        </div>
        {!setup.machines.length ? (
          <div className="rounded-2xl border border-dashed border-slate-300 py-10 text-center text-sm text-slate-500 dark:border-gray-700 dark:text-gray-400">
            {t('ckin.noMachines')}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-gray-800">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-gray-800/60 dark:text-gray-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">
                    {t('ckin.machine')}
                  </th>
                  <th className="px-4 py-2.5 font-medium">
                    {t('ckin.location')}
                  </th>
                  <th className="px-4 py-2.5 font-medium">{t('ckin.key')}</th>
                  <th className="px-4 py-2.5 font-medium">
                    {t('ckin.lastSeen')}
                  </th>
                  <th className="px-4 py-2.5 font-medium">
                    {t('ckin.active')}
                  </th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {setup.machines.map((m) => (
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
                    <td className="px-4 py-3 text-slate-600 dark:text-gray-300">
                      {locName(m.locationId) || '—'}
                    </td>
                    <td className="px-4 py-3">
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs dark:bg-gray-800">
                        {m.keyPrefix}…
                      </code>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-gray-300">
                      {m.lastSeenAt ? (
                        <>
                          {formatDateTime(new Date(m.lastSeenAt), lang)}
                          <p className="text-xs text-slate-400">
                            {m.punchCount === 1
                              ? t('ckin.punchOne')
                              : t('ckin.punches', { n: m.punchCount })}
                          </p>
                        </>
                      ) : (
                        <span className="text-slate-400">
                          {t('ckin.never')}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Switch
                        size="sm"
                        color="success"
                        isSelected={m.active}
                        onValueChange={(v) => toggleMachine(m, v)}
                        aria-label={t('ckin.active')}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="sm"
                          variant="light"
                          isIconOnly
                          aria-label={t('ckin.edit')}
                          onPress={() => onEditMachine(m)}
                        >
                          <Edit2 size={16} color="currentColor" />
                        </Button>
                        <Button
                          size="sm"
                          variant="light"
                          isIconOnly
                          aria-label={t('ckin.newKey')}
                          onPress={() => newKey(m)}
                        >
                          <Key size={16} color="currentColor" />
                        </Button>
                        <Button
                          size="sm"
                          variant="light"
                          color="danger"
                          isIconOnly
                          aria-label={t('ckin.delete')}
                          onPress={() => remove(m)}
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
        )}
      </div>
      <MachineKeyDialog machine={revealed} onClose={() => setRevealed(null)} />
    </div>
  );
}

/** Add or edit a machine. A new machine's key is shown once afterwards. */
export function MachineDialog({
  machine,
  setup,
  onClose,
  onSaved
}: {
  machine: Machine | 'new' | null;
  setup: CheckInSetup | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [serialNo, setSerialNo] = useState('');
  const [locationId, setLocationId] = useState('');
  const [saving, setSaving] = useState(false);
  const [revealed, setRevealed] = useState<Machine | null>(null);

  useEffect(() => {
    if (!machine) return;
    const m = machine === 'new' ? null : machine;
    setName(m?.name || '');
    setSerialNo(m?.serialNo || '');
    setLocationId(m?.locationId ? String(m.locationId) : '');
  }, [machine]);

  const save = async () => {
    setSaving(true);
    try {
      const r = await saveMachine({
        ...(machine && machine !== 'new' ? machine : {}),
        name: name.trim(),
        serialNo: serialNo.trim() || null,
        locationId: locationId ? Number(locationId) : null
      });
      onSaved();
      onClose();
      if (r.data.payload?.key) setRevealed(r.data.payload);
      else toast.success(t('ckin.machineSaved'));
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Modal isOpen={!!machine} onOpenChange={(o) => !o && onClose()}>
        <ModalContent>
          <ModalHeader>
            {machine === 'new' ? t('ckin.addMachine') : t('ckin.editMachine')}
          </ModalHeader>
          <ModalBody className="gap-3">
            <Input
              label={t('ckin.machineName')}
              placeholder={t('ckin.machineNameHint')}
              value={name}
              onValueChange={setName}
              isRequired
              variant="bordered"
            />
            <Input
              label={t('ckin.serialNo')}
              value={serialNo}
              onValueChange={setSerialNo}
              variant="bordered"
            />
            <Select
              label={t('ckin.location')}
              variant="bordered"
              selectedKeys={locationId ? new Set([locationId]) : new Set()}
              onSelectionChange={(k) =>
                setLocationId(String(Array.from(k)[0] ?? ''))
              }
              items={[
                { key: '', text: t('ckin.noLocation') },
                ...(setup?.locations || []).map((l) => ({
                  key: String(l.id),
                  text: l.name
                }))
              ]}
            >
              {(o) => <SelectItem key={o.key}>{o.text}</SelectItem>}
            </Select>
          </ModalBody>
          <ModalFooter>
            <Button variant="light" onPress={onClose}>
              {t('ckin.cancel')}
            </Button>
            <Button
              color="primary"
              className="bg-indigo-600"
              isLoading={saving}
              isDisabled={!name.trim()}
              onPress={save}
            >
              {t('ckin.save')}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
      <MachineKeyDialog machine={revealed} onClose={() => setRevealed(null)} />
    </>
  );
}

/** Shows a machine's key once, with what to configure on the device. */
function MachineKeyDialog({
  machine,
  onClose
}: {
  machine: Machine | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const url = machinePunchUrl();
  const example = machine?.key
    ? `curl -X POST ${url} \\\n  -H "Content-Type: application/json" \\\n  -H "X-Machine-Key: ${machine.key}" \\\n  -d '{"employeeId":"EMP001","time":"2026-12-10T08:01:30","type":"AUTO"}'`
    : '';
  return (
    <Modal
      isOpen={!!machine?.key}
      onOpenChange={(o) => !o && onClose()}
      size="2xl"
      isDismissable={false}
    >
      <ModalContent>
        <ModalHeader className="flex items-center gap-2">
          <Key size={20} color="#D97706" variant="Bold" />{' '}
          {t('ckin.keyTitle', { name: machine?.name || '' })}
        </ModalHeader>
        <ModalBody className="gap-4">
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-500/15 dark:text-amber-200">
            {t('ckin.keyOnce')}
          </p>
          <Field label={t('ckin.key')} value={machine?.key || ''} />
          <Field label={t('ckin.endpoint')} value={url} />
          <div>
            <div className="mb-1 flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500 dark:text-gray-400">
                {t('ckin.example')}
              </p>
              <Button
                size="sm"
                variant="light"
                startContent={<Copy size={14} color="currentColor" />}
                onPress={() => copy(example, t('ckin.copied'))}
              >
                {t('ckin.copy')}
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-xl bg-slate-900 p-3 text-xs leading-relaxed text-slate-100">
              {example}
            </pre>
            <p className="mt-2 text-xs text-slate-500 dark:text-gray-400">
              {t('ckin.exampleHint')}
            </p>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button color="primary" className="bg-indigo-600" onPress={onClose}>
            {t('ckin.keySaved')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  const { t } = useI18n();
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-slate-500 dark:text-gray-400">
        {label}
      </p>
      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-gray-800 dark:bg-gray-800/60">
        <code className="min-w-0 flex-1 break-all text-sm text-slate-800 dark:text-gray-100">
          {value}
        </code>
        <Button
          size="sm"
          variant="light"
          isIconOnly
          aria-label={t('ckin.copy')}
          onPress={() => copy(value, t('ckin.copied'))}
        >
          <Copy size={16} color="currentColor" />
        </Button>
      </div>
    </div>
  );
}
