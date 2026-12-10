'use client';
import { sharedRequest, invalidateShared } from '@/lib/sharedRequest';
import { useEffect, useState } from 'react';
import ihttps from '@/backend/ihttp';

export type Branding = {
  id?: string;
  name?: string;
  code?: string;
  logo?: string | null;
  /** Square mark for the collapsed sidebar */
  icon?: string | null;
  brandColor?: string | null;
  /** Work schedule (hour set id) given to new employees; null = the company's first schedule */
  defaultHourSetId?: number | null;
  /** Email domains allowed for "Sign in with Google"; empty = any */
  googleDomains?: string[];
};

const KEY = 'brand';
const EVENT = 'branding-changed';
export const DEFAULT_BRAND_COLOR = '#4F46E5';

const read = (): Branding | null => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
};

/** Tells every header on the page that the logo or colour changed. */
export const announceBranding = (b: Branding) => {
  localStorage.setItem(KEY, JSON.stringify(b));
  window.dispatchEvent(new Event(EVENT));
};

export const getBranding = () =>
  sharedRequest(
    'branding',
    () =>
      ihttps.get('v1/company/branding', {
        headers: { Authorization: `Bearer ${localStorage.getItem('tid')}` }
      }),
    10_000
  );

export const saveBranding = (body: {
  logo?: string | null;
  icon?: string | null;
  brandColor?: string | null;
  defaultHourSetId?: number | null;
  googleDomains?: string[];
}) => {
  invalidateShared('branding');
  return ihttps.put('v1/company/branding', body, {
    headers: { Authorization: `Bearer ${localStorage.getItem('tid')}` }
  });
};

/** The signed-in company's name, logo and colour (cached, refreshed once per page load). */
export function useBranding(token?: string | null) {
  const [brand, setBrand] = useState<Branding | null>(null);

  useEffect(() => {
    setBrand(read());
    const onChange = () => setBrand(read());
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, []);

  useEffect(() => {
    if (!token) return;
    getBranding()
      .then((r) => r.data?.payload && announceBranding(r.data.payload))
      .catch(() => undefined);
  }, [token]);

  useEffect(() => {
    document.documentElement.style.setProperty(
      '--brand',
      brand?.brandColor || DEFAULT_BRAND_COLOR
    );
  }, [brand?.brandColor]);

  return brand;
}
