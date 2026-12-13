'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@nextui-org/react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/features/employees/api/management';
import {
  announceBranding,
  Branding,
  DEFAULT_BRAND_COLOR,
  getBranding,
  saveBranding
} from '@/hooks/useBranding';
import { Skeleton } from '@/components/ui/skeleton';
import { FormSkeleton } from '@/components/ui/skeletons';

const PRESETS = [
  '#4F46E5',
  '#2563EB',
  '#0F766E',
  '#16A34A',
  '#CA8A04',
  '#EA580C',
  '#DC2626',
  '#9333EA',
  '#111827'
];

/** Shrinks an image to fit 320x320 and returns it as a PNG data URL (keeps logos small). */
function toLogoDataUrl(file: File, max = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type))
      return reject(new Error('Choose a PNG, JPEG, WebP or SVG image.'));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(
        1,
        max / Math.max(img.width || 320, img.height || 320)
      );
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round((img.width || 320) * scale));
      c.height = Math.max(1, Math.round((img.height || 320) * scale));
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('This image could not be read.'));
    img.src = url;
  });
}

/** Company logo, icon and main colour. The logo shows in the open sidebar, the icon in the closed one. */
export default function CompanyBranding() {
  const [brand, setBrand] = useState<Branding | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [icon, setIcon] = useState<string | null>(null);
  const [color, setColor] = useState(DEFAULT_BRAND_COLOR);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getBranding()
      .then((r) => {
        const b: Branding = r.data?.payload || {};
        setBrand(b);
        setLogo(b.logo || null);
        setIcon(b.icon || null);
        setColor(b.brandColor || DEFAULT_BRAND_COLOR);
      })
      .catch((e) => toast.error(errorMessage(e, 'Could not load branding.')));
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const res = await saveBranding({
        logo: logo || '',
        icon: icon || '',
        brandColor: color
      });
      announceBranding(res.data.payload);
      setBrand(res.data.payload);
      toast.success('Branding saved');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save branding.'));
    } finally {
      setSaving(false);
    }
  };

  // while loading: the image and colour settings, then the preview
  if (!brand)
    return (
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_320px]">
        <FormSkeleton fields={3} buttons={false} />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    );
  const changed =
    (logo || null) !== (brand.logo || null) ||
    (icon || null) !== (brand.icon || null) ||
    color !== (brand.brandColor || DEFAULT_BRAND_COLOR);
  const name = brand.name || '';

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-5">
        <ImageSlot
          title="Logo"
          hint="Shown at the top of the open sidebar. A wide logo on a transparent background works best."
          value={logo}
          onChange={setLogo}
          wide
          max={480}
        />
        <ImageSlot
          title="Icon"
          hint="A square mark shown when the sidebar is closed. Without one, the company name is shown."
          value={icon}
          onChange={setIcon}
          max={160}
        />
        <div>
          <p className="mb-2 text-sm font-medium">Main colour</p>
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                onClick={() => setColor(c)}
                className={`h-8 w-8 rounded-full border-2 ${
                  color.toUpperCase() === c
                    ? 'border-gray-900 dark:border-white'
                    : 'border-transparent'
                }`}
                style={{ background: c }}
              />
            ))}
            <label className="ml-1 flex items-center gap-2 text-xs text-gray-500">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value.toUpperCase())}
                className="h-8 w-10 cursor-pointer"
              />
              {color}
            </label>
          </div>
        </div>
        <Button
          color="primary"
          isDisabled={!changed}
          isLoading={saving}
          onPress={save}
        >
          Save branding
        </Button>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Preview</p>
        <div className="flex gap-3">
          <div className="flex-1 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <p className="border-b px-3 py-1.5 text-[11px] font-semibold uppercase text-gray-400">
              Sidebar open
            </p>
            <div className="flex h-16 items-center px-3">
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logo}
                  alt=""
                  className="max-h-10 max-w-full object-contain"
                />
              ) : (
                <span className="line-clamp-2 text-sm font-bold text-gray-900">
                  {name}
                </span>
              )}
            </div>
            <div className="space-y-2 px-3 pb-3">
              <div className="h-2 w-2/3 rounded bg-gray-100" />
              <span
                className="inline-block rounded-md px-3 py-1 text-xs text-white"
                style={{ background: color }}
              >
                Button
              </span>
            </div>
          </div>
          <div className="w-[76px] overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
            <p className="border-b px-1 py-1.5 text-center text-[11px] font-semibold uppercase text-gray-400">
              Closed
            </p>
            <div className="flex h-16 items-center justify-center px-1">
              {icon ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={icon}
                  alt=""
                  className="h-10 w-10 rounded-lg object-contain"
                />
              ) : (
                <span className="line-clamp-3 break-words text-center text-[11px] font-bold leading-tight text-gray-900">
                  {name}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ImageSlot({
  title,
  hint,
  value,
  onChange,
  wide,
  max
}: {
  title: string;
  hint: string;
  value: string | null;
  onChange: (v: string | null) => void;
  wide?: boolean;
  max: number;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const pick = async (file?: File) => {
    if (!file) return;
    try {
      onChange(await toLogoDataUrl(file, max));
    } catch (e: any) {
      toast.error(e.message);
    }
  };
  return (
    <div>
      <p className="mb-2 text-sm font-medium">{title}</p>
      <div className="flex items-center gap-4">
        <div
          className={`flex h-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-gray-300 bg-white p-2 ${
            wide ? 'w-40' : 'w-20'
          }`}
        >
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={value}
              alt={title}
              className="max-h-full max-w-full object-contain"
            />
          ) : (
            <span className="text-xs text-gray-400">None</span>
          )}
        </div>
        <div className="flex flex-col gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="hidden"
            onChange={(e) => {
              pick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="flat"
              color="primary"
              onPress={() => fileRef.current?.click()}
            >
              {value
                ? `Change ${title.toLowerCase()}`
                : `Upload ${title.toLowerCase()}`}
            </Button>
            {value && (
              <Button
                size="sm"
                variant="light"
                color="danger"
                onPress={() => onChange(null)}
              >
                Remove
              </Button>
            )}
          </div>
          <p className="max-w-sm text-[11px] text-gray-500">
            {hint} PNG, JPEG, WebP or SVG.
          </p>
        </div>
      </div>
    </div>
  );
}
