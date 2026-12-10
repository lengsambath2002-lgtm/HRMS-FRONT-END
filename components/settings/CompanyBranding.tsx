'use client';
import React, { useEffect, useRef, useState } from 'react';
import { Button, Spinner } from '@nextui-org/react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/backend/management';
import { announceBranding, Branding, DEFAULT_BRAND_COLOR, getBranding, saveBranding } from '@/hooks/useBranding';

const PRESETS = ['#596AF4', '#2563EB', '#0F766E', '#16A34A', '#CA8A04', '#EA580C', '#DC2626', '#9333EA', '#111827'];

/** Shrinks an image to fit 320x320 and returns it as a PNG data URL (keeps logos small). */
function toLogoDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) return reject(new Error('Choose a PNG, JPEG, WebP or SVG image.'));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 320 / Math.max(img.width || 320, img.height || 320));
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

/** Company logo and main colour, shown in the app header for everyone in the company. */
export default function CompanyBranding() {
  const [brand, setBrand] = useState<Branding | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [color, setColor] = useState(DEFAULT_BRAND_COLOR);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getBranding()
      .then((r) => {
        const b: Branding = r.data?.payload || {};
        setBrand(b);
        setLogo(b.logo || null);
        setColor(b.brandColor || DEFAULT_BRAND_COLOR);
      })
      .catch((e) => toast.error(errorMessage(e, 'Could not load branding.')));
  }, []);

  const pick = async (file?: File) => {
    if (!file) return;
    try {
      setLogo(await toLogoDataUrl(file));
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const res = await saveBranding({ logo: logo || '', brandColor: color });
      announceBranding(res.data.payload);
      setBrand(res.data.payload);
      toast.success('Branding saved');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save branding.'));
    } finally {
      setSaving(false);
    }
  };

  if (!brand) return <Spinner size="sm" />;
  const changed = (logo || null) !== (brand.logo || null) || color !== (brand.brandColor || DEFAULT_BRAND_COLOR);

  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-5">
        <div>
          <p className="mb-2 text-sm font-medium">Logo</p>
          <div className="flex items-center gap-4">
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl border border-dashed border-gray-300 bg-white">
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={logo} alt="Logo" className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="text-2xl font-bold" style={{ color }}>
                  {(brand.name || '?').charAt(0).toUpperCase()}
                </span>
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
              <Button size="sm" variant="flat" color="primary" onPress={() => fileRef.current?.click()}>
                {logo ? 'Change logo' : 'Upload logo'}
              </Button>
              {logo && (
                <Button size="sm" variant="light" color="danger" onPress={() => setLogo(null)}>
                  Remove
                </Button>
              )}
              <p className="text-[11px] text-gray-500">PNG, JPEG, WebP or SVG. A wide logo on a transparent background works best.</p>
            </div>
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Main colour</p>
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                onClick={() => setColor(c)}
                className={`h-8 w-8 rounded-full border-2 ${color.toUpperCase() === c ? 'border-gray-900 dark:border-white' : 'border-transparent'}`}
                style={{ background: c }}
              />
            ))}
            <label className="ml-1 flex items-center gap-2 text-xs text-gray-500">
              <input type="color" value={color} onChange={(e) => setColor(e.target.value.toUpperCase())} className="h-8 w-10 cursor-pointer" />
              {color}
            </label>
          </div>
        </div>
        <Button color="primary" isDisabled={!changed} isLoading={saving} onPress={save}>
          Save branding
        </Button>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Preview</p>
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex h-14 items-center gap-2 border-b px-4" style={{ color }}>
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="h-8 max-w-[100px] object-contain" />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-lg text-xs font-bold text-white" style={{ background: color }}>
                {(brand.name || '?').charAt(0).toUpperCase()}
              </span>
            )}
            <span className="truncate text-sm font-semibold">{brand.name}</span>
          </div>
          <div className="space-y-2 p-4">
            <div className="h-2 w-2/3 rounded bg-gray-100" />
            <div className="h-2 w-1/2 rounded bg-gray-100" />
            <span className="mt-2 inline-block rounded-md px-3 py-1 text-xs text-white" style={{ background: color }}>
              Button
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
