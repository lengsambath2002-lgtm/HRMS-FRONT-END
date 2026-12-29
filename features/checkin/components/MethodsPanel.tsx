'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useState } from 'react';
import {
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
import { Copy, FingerScan, Key, Mobile, ScanBarcode } from 'iconsax-react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { cn } from '@/lib/utils';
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
import MachineScan from '@/features/checkin/components/MachineScan';

/** Icon tile per method (tone classes, no hex: docs/UI_REVIEW.md §3.1). */
const METHOD_META: Record<CheckInMethod, { icon: any; tile: string }> = {
  MOBILE: { icon: Mobile, tile: 'bg-primary-soft text-primary-text' },
  QR: { icon: ScanBarcode, tile: 'bg-info-soft text-info-text' },
  MACHINE: { icon: FingerScan, tile: 'bg-warning-soft text-warning-text' }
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
  onEditMachine,
  locations
}: {
  setup: CheckInSetup | null;
  onChanged: () => void;
  onAddMachine: () => void;
  onEditMachine: (m: Machine) => void;
  /** the check-in locations section, shown between the methods and the machines */
  locations?: React.ReactNode;
}) {
  const { t } = useI18n();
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
              className="rounded-2xl border border-border p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <Skeleton className="h-10 w-10 rounded-lg" />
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
      <section aria-labelledby="ckin-methods-title" className="space-y-3">
        <h3
          id="ckin-methods-title"
          className="text-base font-semibold text-foreground sm:text-lg"
        >
          {t('setxCk.methodsTitle')}
        </h3>
        <div className="grid gap-3 md:grid-cols-3">
          {(['MOBILE', 'QR', 'MACHINE'] as CheckInMethod[]).map((m) => {
            const meta = METHOD_META[m];
            const Icon = meta.icon;
            const on = setup.methods.includes(m);
            const needsLocation =
              m !== 'MACHINE' && on && activeLocations === 0;
            return (
              <div
                key={m}
                className={cn(
                  'flex flex-col rounded-2xl border p-4 transition-colors duration-150 sm:p-5',
                  on
                    ? 'border-primary/40 bg-background'
                    : 'border-border bg-gray-50 dark:bg-white/5'
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <span
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
                      meta.tile
                    )}
                  >
                    <Icon size={20} variant="Bold" color="currentColor" />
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
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">
                    {t(`ckin.method.${m}`)}
                  </p>
                  <Badge tone={on ? 'success' : 'neutral'} nowrap>
                    {on ? t('setxCk.on') : t('setxCk.off')}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t(`ckin.methodHint.${m}`)}
                </p>
                {needsLocation && (
                  <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-xs font-medium text-warning-text">
                    {t('ckin.needsLocation')}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {locations}
      <MachineScan
        setup={setup}
        onChanged={onChanged}
        onAdd={onAddMachine}
        onEdit={onEditMachine}
        onNewKey={newKey}
        onRemove={remove}
        onToggle={toggleMachine}
      />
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
  const [address, setAddress] = useState('');
  const [port, setPort] = useState('4370');
  const [saving, setSaving] = useState(false);
  const [revealed, setRevealed] = useState<Machine | null>(null);

  useEffect(() => {
    if (!machine) return;
    const m = machine === 'new' ? null : machine;
    setName(m?.name || '');
    setSerialNo(m?.serialNo || '');
    setLocationId(m?.locationId ? String(m.locationId) : '');
    setAddress(m?.address || '');
    setPort(String(m?.port || 4370));
  }, [machine]);

  const save = async () => {
    setSaving(true);
    try {
      const r = await saveMachine({
        ...(machine && machine !== 'new' ? machine : {}),
        name: name.trim(),
        serialNo: serialNo.trim() || null,
        locationId: locationId ? Number(locationId) : null,
        address: address.trim() || null,
        port: port.trim() ? Number(port) : 4370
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
      <Modal
        isOpen={!!machine}
        onOpenChange={(o) => !o && onClose()}
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          <ModalHeader>
            {machine === 'new' ? t('ckin.addMachine') : t('ckin.editMachine')}
          </ModalHeader>
          <ModalBody className="gap-4">
            <Input
              labelPlacement="outside"
              label={t('ckin.machineName')}
              placeholder={t('ckin.machineNameHint')}
              value={name}
              onValueChange={setName}
              isRequired
              variant="bordered"
            />
            <Input
              labelPlacement="outside"
              placeholder=" "
              label={t('ckin.serialNo')}
              value={serialNo}
              onValueChange={setSerialNo}
              variant="bordered"
            />
            <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
              <Input
                labelPlacement="outside"
                label={t('ckin.scan.address')}
                placeholder="192.168.1.20"
                description={t('ckin.scan.addressHint')}
                value={address}
                onValueChange={setAddress}
                variant="bordered"
              />
              <Input
                labelPlacement="outside"
                placeholder=" "
                label={t('ckin.scan.port')}
                type="number"
                min={1}
                max={65535}
                value={port}
                onValueChange={setPort}
                variant="bordered"
              />
            </div>
            <Select
              labelPlacement="outside"
              placeholder={t('ckin.noLocation')}
              label={t('ckin.scan.site')}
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
            <Button variant="secondary" onClick={onClose}>
              {t('ckin.cancel')}
            </Button>
            <Button loading={saving} disabled={!name.trim()} onClick={save}>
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
      placement="auto"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex items-center gap-2">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning-text">
            <Key size={20} color="currentColor" variant="Bold" />
          </span>
          {t('ckin.keyTitle', { name: machine?.name || '' })}
        </ModalHeader>
        <ModalBody className="gap-4">
          <Banner tone="warning">{t('ckin.keyOnce')}</Banner>
          <Field label={t('ckin.key')} value={machine?.key || ''} />
          <Field label={t('ckin.endpoint')} value={url} />
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-secondary-fg">
                {t('ckin.example')}
              </p>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => copy(example, t('ckin.copied'))}
              >
                <Copy size={16} color="currentColor" />
                {t('ckin.copy')}
              </Button>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-border bg-gray-900 p-3 text-xs leading-relaxed text-gray-100">
              {example}
            </pre>
            <p className="mt-2 text-xs text-muted-foreground">
              {t('ckin.exampleHint')}
            </p>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button onClick={onClose}>{t('ckin.keySaved')}</Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  const { t } = useI18n();
  return (
    <div>
      <p className="mb-1 text-xs font-medium text-secondary-fg">{label}</p>
      <div className="flex items-center gap-2 rounded-lg border border-border bg-gray-50 py-1 pl-3 pr-1 dark:bg-white/5">
        <code className="min-w-0 flex-1 break-all text-sm text-foreground">
          {value}
        </code>
        <IconButton
          label={`${t('ckin.copy')}: ${label}`}
          icon={<Copy size={18} color="currentColor" />}
          onClick={() => copy(value, t('ckin.copied'))}
        />
      </div>
    </div>
  );
}
