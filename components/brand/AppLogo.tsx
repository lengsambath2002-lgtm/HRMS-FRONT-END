'use client';

import { DEFAULT_BRAND_COLOR, useBranding } from '@/hooks/useBranding';

/** Product name shown before sign-in, or when a company has no name yet. */
export const PRODUCT_NAME = 'E-HRMS';
export const PRODUCT_TAGLINE = 'People, time and leave, together.';
/** The app icon (people, clipboard and the E-HRMS name on a white tile). */
export const PRODUCT_LOGO = '/logo/e-hrms-icon.png';
/** The people mark alone, on a clear background; put it on white (it is navy). */
export const PRODUCT_MARK = '/logo/e-hrms-mark.png';

type Props = {
  /** Pixel size of the (square) mark. */
  size?: number;
  /**
   * 'company' (default): the signed-in company's logo, else its initial, else the E-HRMS mark.
   * 'product': always the E-HRMS mark (use on public pages such as sign-in).
   */
  variant?: 'company' | 'product';
  className?: string;
};

export default function AppLogo({
  size = 35,
  variant = 'company',
  className
}: Props) {
  const brand = useBranding(
    variant === 'company' && typeof window !== 'undefined'
      ? localStorage.getItem('tid')
      : null
  );

  if (variant === 'company' && brand?.logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={brand.logo}
        alt={brand.name ? `${brand.name} logo` : 'Company logo'}
        className={className ?? 'object-contain'}
        style={{ height: size, maxWidth: size * 3.5 }}
      />
    );
  }

  if (variant === 'company' && brand?.name) {
    return (
      <span
        aria-label={brand.name}
        className={`flex items-center justify-center rounded-lg font-bold text-white ${
          className ?? ''
        }`}
        style={{
          width: size,
          height: size,
          fontSize: Math.round(size * 0.42),
          background: brand.brandColor || DEFAULT_BRAND_COLOR
        }}
      >
        {brand.name.trim().charAt(0).toUpperCase()}
      </span>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={PRODUCT_LOGO}
      alt={PRODUCT_NAME}
      width={size}
      height={size}
      className={className}
    />
  );
}

/** The E-HRMS mark with its wordmark, for public pages and the top bar. */
export function ProductWordmark({
  size = 36,
  light = false,
  markOnlyOnPhone = false
}: {
  size?: number;
  /** On a dark or coloured surface: the mark sits on a white tile and the name is white. */
  light?: boolean;
  /** Below 640 px show only the mark (the phone header has no room for the name). */
  markOnlyOnPhone?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`inline-flex shrink-0 items-center justify-center ${
          light
            ? 'rounded-xl bg-white shadow-sm'
            : 'dark:rounded-lg dark:bg-white dark:p-0.5'
        }`}
        style={{ width: size, height: size }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={PRODUCT_MARK}
          alt={markOnlyOnPhone ? PRODUCT_NAME : ''}
          width={light ? Math.round(size * 0.84) : size}
          height={light ? Math.round(size * 0.84) : size}
        />
      </span>
      <span
        aria-hidden={markOnlyOnPhone || undefined}
        className={`whitespace-nowrap font-extrabold tracking-tight ${
          markOnlyOnPhone ? 'hidden sm:inline' : ''
        } ${light ? 'text-white' : 'text-[#0B2A6F] dark:text-white'}`}
        style={{ fontSize: Math.round(size * 0.6) }}
      >
        <span
          className={
            light ? 'text-sky-200' : 'text-[#1273E6] dark:text-sky-400'
          }
        >
          E-
        </span>
        HRMS
      </span>
    </span>
  );
}
