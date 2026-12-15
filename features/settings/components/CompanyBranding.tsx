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

/**
 * Cuts off the blank (white or clear) margins around an image, then shrinks it so its longer side
 * is at most `max` px. Returns a PNG data URL. Without the trim, a logo with wide margins shows tiny.
 */
export function toLogoDataUrl(file: File, max = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type))
      return reject(new Error('Choose a PNG, JPEG, WebP or SVG image.'));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      // Draw at up to 2000 px to find the margins (SVGs without a size get 1000 px)
      const w0 = img.width || 1000,
        h0 = img.height || 1000;
      const k = Math.min(1, 2000 / Math.max(w0, h0));
      const src = document.createElement('canvas');
      src.width = Math.max(1, Math.round(w0 * k));
      src.height = Math.max(1, Math.round(h0 * k));
      const sx = src.getContext('2d', { willReadFrequently: true })!;
      sx.drawImage(img, 0, 0, src.width, src.height);
      const { data } = sx.getImageData(0, 0, src.width, src.height);
      let x0 = src.width,
        y0 = src.height,
        x1 = -1,
        y1 = -1;
      for (let y = 0; y < src.height; y++)
        for (let x = 0; x < src.width; x++) {
          const i = (y * src.width + x) * 4;
          const blank =
            data[i + 3] < 16 ||
            (data[i] > 245 && data[i + 1] > 245 && data[i + 2] > 245);
          if (blank) continue;
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
      // Nothing but blank: keep the whole image
      if (x1 < 0) [x0, y0, x1, y1] = [0, 0, src.width - 1, src.height - 1];
      const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.02);
      x0 = Math.max(0, x0 - pad);
      y0 = Math.max(0, y0 - pad);
      x1 = Math.min(src.width - 1, x1 + pad);
      y1 = Math.min(src.height - 1, y1 + pad);
      const cw = x1 - x0 + 1,
        ch = y1 - y0 + 1;
      // The server takes up to 400,000 characters: shrink a very detailed image until it fits
      let scale = Math.min(1, max / Math.max(cw, ch));
      for (;;) {
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(cw * scale));
        c.height = Math.max(1, Math.round(ch * scale));
        const cx = c.getContext('2d')!;
        cx.imageSmoothingQuality = 'high';
        cx.drawImage(src, x0, y0, cw, ch, 0, 0, c.width, c.height);
        const out = c.toDataURL('image/png');
        if (out.length <= 380_000 || Math.max(c.width, c.height) <= 64)
          return resolve(out);
        scale *= 0.8;
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This image could not be read.'));
    };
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
          hint="Shown at the top of the open sidebar, up to 216 x 44 px. Best: a wide logo (about 4:1, for example 800 x 200 px) on a clear background. Blank margins are cut off for you."
          value={logo}
          onChange={setLogo}
          wide
          max={880}
        />
        <ImageSlot
          title="Icon"
          hint="A square mark shown when the sidebar is closed (40 x 40 px). Best: at least 160 x 160 px. Without one, the company name is shown."
          value={icon}
          onChange={setIcon}
          max={240}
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
