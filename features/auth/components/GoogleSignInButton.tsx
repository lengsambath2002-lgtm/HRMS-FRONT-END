'use client';

import { useEffect, useRef, useState } from 'react';

// "Sign in with Google" using Google Identity Services.
// Google returns an ID token (a signed JWT) to the browser; the backend verifies it and signs
// the person in to the HRMS account that uses the same, Google-verified email address.

declare global {
  interface Window {
    google?: any;
  }
}

const GSI_SRC = 'https://accounts.google.com/gsi/client';
const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

let gsiLoader: Promise<void> | null = null;
let gsiLocale: string | null = null;

/**
 * Loads Google Identity Services in the given language. Google takes the button language from the
 * script URL (hl), not from renderButton's locale, so a language change reloads the script.
 */
function loadGoogleIdentityServices(locale: string): Promise<void> {
  if (typeof window === 'undefined')
    return Promise.reject(new Error('No window'));
  if (gsiLoader && gsiLocale === locale) return gsiLoader;
  if (gsiLocale !== null && gsiLocale !== locale) {
    document
      .querySelectorAll(`script[src^="${GSI_SRC}"]`)
      .forEach((el) => el.remove());
    delete window.google;
  }
  gsiLocale = locale;
  gsiLoader = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `${GSI_SRC}?hl=${encodeURIComponent(locale)}`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoader = null; // allow a retry on the next mount
      gsiLocale = null;
      reject(new Error('Could not load Google sign-in'));
    };
    document.head.appendChild(script);
  });
  return gsiLoader;
}

type Props = {
  /** Called with the Google ID token after the person picks their Google account. */
  onCredential: (idToken: string) => void;
  /** UI language for Google's button, e.g. 'en' or 'km'. */
  locale?: string;
  disabled?: boolean;
};

export default function GoogleSignInButton({
  onCredential,
  locale = 'en',
  disabled = false
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    if (!CLIENT_ID) return;
    let cancelled = false;

    loadGoogleIdentityServices(locale)
      .then(() => {
        const el = containerRef.current;
        if (cancelled || !el || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (response: { credential?: string }) => {
            if (response?.credential) callbackRef.current(response.credential);
          },
          ux_mode: 'popup',
          auto_select: false,
          cancel_on_tap_outside: true,
          use_fedcm_for_prompt: true
        });
        el.innerHTML = '';
        window.google.accounts.id.renderButton(el, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'signin_with',
          shape: 'rectangular',
          logo_alignment: 'center',
          // Google's button accepts 200-400 px
          width: Math.min(400, Math.max(200, el.offsetWidth || 360)),
          locale
        });
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });

    return () => {
      cancelled = true;
    };
  }, [locale]);

  // Not configured, or Google's script is blocked (offline, ad blocker): show nothing.
  if (!CLIENT_ID || unavailable) return null;

  return (
    <div
      aria-busy={disabled}
      className={disabled ? 'pointer-events-none opacity-60' : undefined}
    >
      {/* A new element per language: Google keeps the text of a button it already drew.
          color-scheme light: Google's frame is a light page, and in dark mode the browser would
          paint an opaque white box behind it; with matching schemes the frame stays transparent. */}
      <div
        key={locale}
        ref={containerRef}
        className="flex w-full justify-center"
        style={{ minHeight: 44, colorScheme: 'light' }}
      />
    </div>
  );
}
