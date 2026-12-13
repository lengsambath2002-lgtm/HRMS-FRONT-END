'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useState } from 'react';
import {
  Button,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Slider,
  Switch
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Edit2, Gps, Location, Maximize4, Trash } from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  currentPosition,
  deleteLocation,
  mapEmbedUrl,
  saveLocation,
  WorkLocation
} from '@/features/checkin/api/checkin';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';

/** The company's check-in locations as cards with a small map. */
export function LocationsGrid({
  locations,
  qrOn,
  onEdit,
  onChanged
}: {
  locations: WorkLocation[] | null;
  qrOn: boolean;
  onEdit: (l: WorkLocation | 'new') => void;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  // while loading: location cards (map on top, name and address under it)
  if (!locations)
    return (
      <Loading className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-gray-800 dark:bg-gray-900"
          >
            <Skeleton className="h-36 w-full rounded-none" />
            <div className="space-y-2 p-4">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-3 w-2/5" />
            </div>
          </div>
        ))}
      </Loading>
    );
  if (!locations.length)
    return (
      <div className="flex flex-col items-center gap-3 py-16 text-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-500 dark:bg-rose-500/15">
          <Location size={24} variant="Bold" color="currentColor" />
        </span>
        <p className="font-medium text-slate-800 dark:text-gray-100">
          {t('ckin.noLocations')}
        </p>
        <p className="max-w-sm text-sm text-slate-500 dark:text-gray-400">
          {t('ckin.noLocationsHint')}
        </p>
        <Button
          size="sm"
          color="primary"
          className="bg-indigo-600"
          onPress={() => onEdit('new')}
        >
          {t('ckin.addLocation')}
        </Button>
      </div>
    );

  const toggle = async (l: WorkLocation, active: boolean) => {
    try {
      await saveLocation({ ...l, active });
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const remove = async (l: WorkLocation) => {
    if (
      !(await confirmAction(t('ckin.deleteLocationConfirm', { name: l.name })))
    )
      return;
    try {
      await deleteLocation(l.id);
      toast.success(t('ckin.locationDeleted'));
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {locations.map((l) => (
        <div
          key={l.id}
          className={`overflow-hidden rounded-2xl border bg-white dark:bg-gray-900 ${
            l.active
              ? 'border-slate-200 dark:border-gray-800'
              : 'border-dashed border-slate-300 opacity-70 dark:border-gray-700'
          }`}
        >
          <div className="relative h-36 overflow-hidden bg-slate-100 dark:bg-gray-800">
            <iframe
              title={l.name}
              src={mapEmbedUrl(l.lat, l.lng, l.radius)}
              className="pointer-events-none h-[200%] w-[200%] origin-top-left scale-50 border-0"
              loading="lazy"
            />
            <Chip
              size="sm"
              className="absolute left-2 top-2 bg-white/95 text-slate-700 shadow-sm"
            >
              {t('ckin.rangeChip', { n: l.radius })}
            </Chip>
          </div>
          <div className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold text-slate-900 dark:text-white">
                  {l.name}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-gray-400">
                  {l.address || `${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}`}
                </p>
              </div>
              <Switch
                size="sm"
                color="success"
                isSelected={l.active}
                onValueChange={(v) => toggle(l, v)}
                aria-label={t('ckin.active')}
              />
            </div>
            <div className="flex items-center gap-1 border-t border-slate-100 pt-3 dark:border-gray-800">
              <Button
                size="sm"
                variant="light"
                startContent={<Edit2 size={14} color="currentColor" />}
                onPress={() => onEdit(l)}
              >
                {t('ckin.edit')}
              </Button>
              {qrOn && l.active && (
                <Button
                  size="sm"
                  variant="light"
                  startContent={<Maximize4 size={14} color="currentColor" />}
                  onPress={() =>
                    window.open(`/checkin-display?l=${l.id}`, '_blank')
                  }
                >
                  {t('ckin.qrScreen')}
                </Button>
              )}
              <Button
                size="sm"
                variant="light"
                color="danger"
                isIconOnly
                className="ml-auto"
                aria-label={t('ckin.delete')}
                onPress={() => remove(l)}
              >
                <Trash size={16} color="currentColor" />
              </Button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** Add or edit a location: name, address, the point (from this browser or typed) and the range. */
export function LocationDialog({
  location,
  onClose,
  onSaved
}: {
  location: WorkLocation | 'new' | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [radius, setRadius] = useState(100);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!location) return;
    const l = location === 'new' ? null : location;
    setName(l?.name || '');
    setAddress(l?.address || '');
    setLat(l ? String(l.lat) : '');
    setLng(l ? String(l.lng) : '');
    setRadius(l?.radius || 100);
    setAccuracy(null);
  }, [location]);

  const locate = async () => {
    setLocating(true);
    try {
      const p = await currentPosition();
      setLat(p.coords.latitude.toFixed(6));
      setLng(p.coords.longitude.toFixed(6));
      setAccuracy(Math.round(p.coords.accuracy));
    } catch (e: any) {
      toast.error(
        e?.code === 1 ? t('ckin.locationDenied') : t('ckin.locationFailed')
      );
    } finally {
      setLocating(false);
    }
  };

  const nLat = Number(lat),
    nLng = Number(lng);
  const hasPoint =
    lat !== '' &&
    lng !== '' &&
    !isNaN(nLat) &&
    !isNaN(nLng) &&
    Math.abs(nLat) <= 90 &&
    Math.abs(nLng) <= 180;

  const save = async () => {
    setSaving(true);
    try {
      await saveLocation({
        id: location && location !== 'new' ? location.id : undefined,
        name: name.trim(),
        address: address.trim() || null,
        lat: nLat,
        lng: nLng,
        radius
      });
      toast.success(t('ckin.locationSaved'));
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={!!location}
      onOpenChange={(o) => !o && onClose()}
      size="2xl"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader>
          {location === 'new' ? t('ckin.addLocation') : t('ckin.editLocation')}
        </ModalHeader>
        <ModalBody className="gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label={t('ckin.locationName')}
              placeholder={t('ckin.locationNameHint')}
              value={name}
              onValueChange={setName}
              isRequired
              variant="bordered"
            />
            <Input
              label={t('ckin.address')}
              value={address}
              onValueChange={setAddress}
              variant="bordered"
            />
          </div>

          <div className="rounded-xl border border-slate-200 p-3 dark:border-gray-800">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                color="primary"
                variant="flat"
                startContent={
                  !locating && <Gps size={16} color="currentColor" />
                }
                isLoading={locating}
                onPress={locate}
              >
                {t('ckin.useMyLocation')}
              </Button>
              <span className="text-xs text-slate-500 dark:text-gray-400">
                {accuracy != null
                  ? t('ckin.accuracy', { n: accuracy })
                  : t('ckin.useMyLocationHint')}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Input
                size="sm"
                label={t('ckin.lat')}
                value={lat}
                onValueChange={setLat}
                variant="bordered"
                inputMode="decimal"
              />
              <Input
                size="sm"
                label={t('ckin.lng')}
                value={lng}
                onValueChange={setLng}
                variant="bordered"
                inputMode="decimal"
              />
            </div>
          </div>

          <div>
            <Slider
              label={t('ckin.range')}
              size="sm"
              step={10}
              minValue={20}
              maxValue={1000}
              value={Math.min(radius, 1000)}
              onChange={(v) => setRadius(Array.isArray(v) ? v[0] : v)}
              getValue={() => t('ckin.meters', { n: radius })}
              className="w-full"
            />
            <div className="mt-2 flex items-center gap-2">
              <Input
                size="sm"
                type="number"
                className="w-32"
                variant="bordered"
                aria-label={t('ckin.range')}
                value={String(radius)}
                onValueChange={(v) =>
                  setRadius(Math.max(0, Math.round(Number(v) || 0)))
                }
                endContent={<span className="text-xs text-slate-400">m</span>}
              />
              <span className="text-xs text-slate-500 dark:text-gray-400">
                {t('ckin.rangeHint')}
              </span>
            </div>
          </div>

          <div className="h-56 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-gray-800 dark:bg-gray-800/60">
            {hasPoint ? (
              <iframe
                title="map"
                src={mapEmbedUrl(nLat, nLng, radius)}
                className="h-full w-full border-0"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                {t('ckin.mapEmpty')}
              </div>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('ckin.cancel')}
          </Button>
          <Button
            color="primary"
            className="bg-indigo-600"
            isLoading={saving}
            isDisabled={!name.trim() || !hasPoint}
            onPress={save}
          >
            {t('ckin.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
