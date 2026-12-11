'use client';

import { DEFAULT_BRAND_COLOR, useBranding } from '@/hooks/useBranding';

/** Product name shown before sign-in, or when a company has no name yet. */
export const PRODUCT_NAME = 'CO-HR';
export const PRODUCT_TAGLINE = 'People, time and leave, together.';
export const PRODUCT_LOGO = '/logo/co-hr.svg';

type Props = {
  /** Pixel size of the (square) mark. */
  size?: number;
  /**
   * 'company' (default): the signed-in company's logo, else its initial, else the CO-HR mark.
   * 'product': always the CO-HR mark (use on public pages such as sign-in).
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

/** The CO-HR mark with its wordmark, for public pages. */
export function ProductWordmark({
  size = 36,
  light = false,
  markOnlyOnPhone = false
}: {
  size?: number;
  light?: boolean;
  /** Below 640 px show only the mark (the phone header has no room for the name). */
  markOnlyOnPhone?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={PRODUCT_LOGO}
        alt={markOnlyOnPhone ? PRODUCT_NAME : ''}
        width={size}
        height={size}
      />
      <span
        aria-hidden={markOnlyOnPhone || undefined}
        className={`whitespace-nowrap font-extrabold tracking-tight ${
          markOnlyOnPhone ? 'hidden sm:inline' : ''
        } ${light ? 'text-white' : 'text-gray-900 dark:text-white'}`}
        style={{ fontSize: Math.round(size * 0.6) }}
      >
        CO
        <span className={light ? 'text-indigo-200' : 'text-indigo-600'}>
          -HR
        </span>
      </span>
    </span>
  );
}
