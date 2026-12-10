import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Utility function to get asset path for production
export function getAssetPath(path: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || '';
  // Remove leading slash if baseUrl already has one
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${cleanPath}`;
}

/** Base path (e.g. /wehrm) when app is deployed under a subpath; empty when at root. */
export function getBasePath(): string {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || '';
  if (!baseUrl) return '';
  try {
    return new URL(baseUrl).pathname.replace(/\/$/, '') || '';
  } catch {
    return '';
  }
}

/** Path to the service worker script (use for registration). */
export function getServiceWorkerPath(): string {
  const basePath = getBasePath();
  return basePath ? `${basePath}/sw.js` : '/sw.js';
}
