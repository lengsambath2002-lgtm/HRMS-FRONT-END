'use client';
/**
 * Phone vs computer. The mobile app shows this site in a WebView, so "phone" means: inside the app,
 * or a touch screen narrower than a tablet. Rules (agreed with the product owner):
 * - set-up screens (settings, roles, policies, balances) are done on a computer;
 * - Excel export / import is a computer task;
 * - approvals, team attendance and device approvals stay on the phone;
 * - checking in is done from the phone, not from a computer browser.
 */
import { useEffect, useState } from 'react';
import { isEmbeddedWebView } from '@/lib/appBridge';

const PHONE_QUERY = '(pointer: coarse) and (max-width: 767px)';

export function isPhoneNow(): boolean {
  if (typeof window === 'undefined') return false;
  return isEmbeddedWebView() || window.matchMedia(PHONE_QUERY).matches;
}

/** null until known (first render on the client), then true / false. */
export function usePhone(): boolean | null {
  const [phone, setPhone] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia(PHONE_QUERY);
    const update = () => setPhone(isEmbeddedWebView() || mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return phone;
}

/**
 * True inside the CO-HR mobile app (the site in a WebView); false in any browser, and on the server
 * and first render. Use it to hide what makes no sense in the app, such as "download the app" or
 * browser web push (WebViews have no Push API).
 */
export function useInApp(): boolean {
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(isEmbeddedWebView()), []);
  return inApp;
}

/** Menu labels of screens that are set up on a computer (hidden on phones). */
export const DESKTOP_ONLY_MENUS = new Set([
  'snp',
  'roles',
  'leavebalances',
  'leaveops',
  'overtimeops',
  'attendanceops'
]);

/** Pages that are set up on a computer. */
export function isDesktopOnlyPath(pathname: string): boolean {
  return /^\/admin\/(snp|sdw|roles|leavebalances|leave-ops|overtime-ops|attendance-ops|schedule)(\/|$)/.test(
    pathname
  );
}

/** Checking in happens on the phone. */
export function isPhoneOnlyPath(pathname: string): boolean {
  return /^\/checkin(\/|$)/.test(pathname);
}
