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
  Slider,
  Switch
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Add, Edit2, Gps, Location, Maximize4, Trash } from 'iconsax-react';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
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
            className="overflow-hidden rounded-2xl border border-border bg-background"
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
      <EmptyState
        icon={<Location size={40} color="currentColor" />}
        title={t('ckin.noLocations')}
        hint={t('ckin.noLocationsHint')}
        action={
          <Button onClick={() => onEdit('new')}>
            <Add size={18} color="currentColor" />
            {t('ckin.addLocation')}
          </Button>
        }
      />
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
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {locations.map((l) => (
        <li key={l.id} className="min-w-0">
          <Card
            className={cn(
              'flex h-full flex-col overflow-hidden',
              !l.active && 'border-dashed border-input'
            )}
          >
            <div
              className={cn(
                'relative h-36 overflow-hidden bg-gray-100 dark:bg-white/5',
                !l.active && 'opacity-60'
              )}
            >
              <iframe
                title={t('setxCk.mapOf', { name: l.name })}
                src={mapEmbedUrl(l.lat, l.lng, l.radius)}
                className="pointer-events-none h-[200%] w-[200%] origin-top-left scale-50 border-0"
                loading="lazy"
                tabIndex={-1}
              />
              <span className="absolute left-2 top-2 rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium text-foreground shadow-sm">
                {t('ckin.rangeChip', { n: l.radius })}
              </span>
            </div>
            <div className="flex flex-1 flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-foreground">
                    {l.name}
                  </p>
                  <p className="break-words text-xs text-muted-foreground">
                    {l.address || `${l.lat.toFixed(5)}, ${l.lng.toFixed(5)}`}
                  </p>
                  {!l.active && (
                    <Badge tone="neutral" className="mt-2">
                      {t('setxCk.off')}
                    </Badge>
                  )}
                </div>
                <Switch
                  size="sm"
                  color="success"
                  isSelected={l.active}
                  onValueChange={(v) => toggle(l, v)}
                  aria-label={`${t('ckin.active')}: ${l.name}`}
                />
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-1 border-t border-border pt-3">
                <Button variant="ghost" onClick={() => onEdit(l)}>
                  <Edit2 size={18} color="currentColor" />
                  {t('ckin.edit')}
                </Button>
                {qrOn && l.active && (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      window.open(`/checkin-display?l=${l.id}`, '_blank')
                    }
                  >
                    <Maximize4 size={18} color="currentColor" />
                    {t('ckin.qrScreen')}
                  </Button>
                )}
                <IconButton
                  variant="danger"
                  className="ml-auto"
                  label={t('setxCk.deleteLocation', { name: l.name })}
                  icon={<Trash size={18} color="currentColor" />}
                  onClick={() => remove(l)}
                />
              </div>
            </div>
          </Card>
        </li>
      ))}
    </ul>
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
      placement="auto"
    >
      <ModalContent>
        <ModalHeader>
          {location === 'new' ? t('ckin.addLocation') : t('ckin.editLocation')}
        </ModalHeader>
        <ModalBody className="gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              labelPlacement="outside"
              label={t('ckin.locationName')}
              placeholder={t('ckin.locationNameHint')}
              value={name}
              onValueChange={setName}
              isRequired
              variant="bordered"
            />
            <Input
              labelPlacement="outside"
              placeholder=" "
              label={t('ckin.address')}
              value={address}
              onValueChange={setAddress}
              variant="bordered"
            />
          </div>

          <div className="rounded-2xl border border-border p-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Button variant="secondary" loading={locating} onClick={locate}>
                {!locating && <Gps size={18} color="currentColor" />}
                {t('ckin.useMyLocation')}
              </Button>
              <span
                className="text-xs text-muted-foreground"
                aria-live="polite"
              >
                {accuracy != null
                  ? t('ckin.accuracy', { n: accuracy })
                  : t('ckin.useMyLocationHint')}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Input
                labelPlacement="outside"
                placeholder=" "
                label={t('ckin.lat')}
                value={lat}
                onValueChange={setLat}
                variant="bordered"
                inputMode="decimal"
              />
              <Input
                labelPlacement="outside"
                placeholder=" "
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
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
              <Input
                type="number"
                className="w-32"
                variant="bordered"
                aria-label={t('ckin.range')}
                value={String(radius)}
                onValueChange={(v) =>
                  setRadius(Math.max(0, Math.round(Number(v) || 0)))
                }
                endContent={
                  <span className="text-xs text-muted-foreground">
                    {t('setxCk.metersUnit')}
                  </span>
                }
              />
              <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                {t('ckin.rangeHint')}
              </span>
            </div>
          </div>

          <div className="h-56 overflow-hidden rounded-2xl border border-border bg-gray-50 dark:bg-white/5">
            {hasPoint ? (
              <iframe
                title={t('setxCk.mapPreview')}
                src={mapEmbedUrl(nLat, nLng, radius)}
                className="h-full w-full border-0"
              />
            ) : (
              <div className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
                {t('ckin.mapEmpty')}
              </div>
            )}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="secondary" onClick={onClose}>
            {t('ckin.cancel')}
          </Button>
          <Button
            loading={saving}
            disabled={!name.trim() || !hasPoint}
            onClick={save}
          >
            {t('ckin.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
