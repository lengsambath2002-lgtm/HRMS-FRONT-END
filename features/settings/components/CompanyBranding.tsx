'use client';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { TickCircle } from 'iconsax-react';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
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
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** Branding presets (a data palette, docs/UI_REVIEW.md §3.1); `name` is under brand.colorName.* */
const PRESETS = [
  { hex: '#4F46E5', name: 'indigo' },
  { hex: '#2563EB', name: 'blue' },
  { hex: '#0F766E', name: 'teal' },
  { hex: '#16A34A', name: 'green' },
  { hex: '#CA8A04', name: 'gold' },
  { hex: '#EA580C', name: 'orange' },
  { hex: '#DC2626', name: 'red' },
  { hex: '#9333EA', name: 'purple' },
  { hex: '#111827', name: 'black' }
] as const;

/**
 * Cuts off the blank (white or clear) margins around an image, then shrinks it so its longer side
 * is at most `max` px. Returns a PNG data URL. Without the trim, a logo with wide margins shows tiny.
 */
export function toLogoDataUrl(file: File, max = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type))
      return reject(new Error('brand.badType'));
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
      reject(new Error('brand.unreadable'));
    };
    img.src = url;
  });
}

/** Company logo, icon and main colour. The logo shows in the open sidebar, the icon in the closed one. */
export default function CompanyBranding() {
  const { t } = useI18n();
  const [brand, setBrand] = useState<Branding | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [icon, setIcon] = useState<string | null>(null);
  const [color, setColor] = useState(DEFAULT_BRAND_COLOR);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoadError(null);
    getBranding()
      .then((r) => {
        const b: Branding = r.data?.payload || {};
        setBrand(b);
        setLogo(b.logo || null);
        setIcon(b.icon || null);
        setColor(b.brandColor || DEFAULT_BRAND_COLOR);
      })
      .catch((e) => {
        const msg = errorMessage(e, t('brand.loadFailed'));
        setLoadError(msg);
        toast.error(msg);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(load, [load]);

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
      toast.success(t('brand.saved'));
    } catch (e) {
      toast.error(errorMessage(e, t('brand.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  if (!brand && loadError)
    return <ErrorState message={loadError} onRetry={load} />;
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
          title={t('brand.logo')}
          hint={t('brand.logoHint')}
          value={logo}
          onChange={setLogo}
          wide
          max={880}
        />
        <ImageSlot
          title={t('brand.icon')}
          hint={t('brand.iconHint')}
          value={icon}
          onChange={setIcon}
          max={240}
        />
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-foreground">
            {t('brand.color')}
          </legend>
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map(({ hex, name: colorName }) => {
              const on = color.toUpperCase() === hex;
              return (
                <button
                  key={hex}
                  type="button"
                  aria-label={t(`brand.colorName.${colorName}`)}
                  aria-pressed={on}
                  title={t(`brand.colorName.${colorName}`)}
                  onClick={() => setColor(hex)}
                  className={`flex h-10 w-10 items-center justify-center rounded-full border-2 text-white transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background ${
                    on ? 'border-foreground' : 'border-transparent'
                  }`}
                  style={{ background: hex }}
                >
                  {on && (
                    <TickCircle
                      size={18}
                      color="currentColor"
                      variant="Bold"
                      aria-hidden
                    />
                  )}
                </button>
              );
            })}
            <label className="ml-1 flex min-h-10 items-center gap-2 text-xs text-muted-foreground">
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value.toUpperCase())}
                className="h-10 w-12 cursor-pointer rounded-lg border border-input bg-background"
              />
              <span>
                {t('brand.customColor')}{' '}
                <span className="tabular-nums">{color}</span>
              </span>
            </label>
          </div>
        </fieldset>
        <div className="flex justify-end border-t border-border pt-4">
          <Button
            type="button"
            disabled={!changed}
            loading={saving}
            onClick={save}
          >
            {t('brand.save')}
          </Button>
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-foreground">
          {t('brand.preview')}
        </p>
        <div className="flex gap-3">
          {/* a picture of the light sidebar, so it keeps light colours in dark mode too */}
          <div className="flex-1 overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <p className="border-b border-gray-200 px-3 py-1.5 text-xs font-semibold uppercase text-gray-500">
              {t('brand.sidebarOpen')}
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
                {t('brand.button')}
              </span>
            </div>
          </div>
          <div className="w-[76px] overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <p className="border-b border-gray-200 px-1 py-1.5 text-center text-xs font-semibold uppercase text-gray-500">
              {t('brand.sidebarClosed')}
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
                <span className="line-clamp-3 break-words text-center text-xs font-bold text-gray-900">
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
  const { t } = useI18n();
  const fileRef = useRef<HTMLInputElement>(null);
  const pick = async (file?: File) => {
    if (!file) return;
    try {
      onChange(await toLogoDataUrl(file, max));
    } catch (e: any) {
      toast.error(t(e.message));
    }
  };
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-foreground">{title}</p>
      <div className="flex flex-wrap items-center gap-4">
        <div
          className={`flex h-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-dashed border-input bg-white p-2 ${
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
            <span className="text-xs text-gray-500">{t('brand.none')}</span>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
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
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => fileRef.current?.click()}
            >
              {value
                ? t('brand.change', { what: title.toLowerCase() })
                : t('brand.upload', { what: title.toLowerCase() })}
            </Button>
            {value && (
              <Button
                type="button"
                variant="danger-outline"
                onClick={() => onChange(null)}
              >
                {t('brand.remove')}
              </Button>
            )}
          </div>
          <p className="max-w-sm text-xs text-muted-foreground">
            {hint} {t('brand.formats')}
          </p>
        </div>
      </div>
    </div>
  );
}
