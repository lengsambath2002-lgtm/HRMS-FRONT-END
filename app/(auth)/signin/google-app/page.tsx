'use client';

/**
 * Google sign-in for the mobile app, opened in the phone's own browser (Google blocks sign-in inside
 * the app's WebView). After the person picks their Google account, the ID token goes back to the app
 * through NEXT_PUBLIC_APP_GOOGLE_RETURN_URL (preferably a verified Android App Link / iOS Universal
 * Link, so no other app can catch it). The token is put in the #fragment, which browsers never send
 * to a server. See docs/mobile-google-signin.md.
 */
import { useState } from 'react';
import GoogleSignInButton from '@/features/auth/components/GoogleSignInButton';
import AuthShell from '@/features/auth/components/AuthShell';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { APP_GOOGLE_RETURN_URL } from '@/lib/appBridge';

export default function GoogleForAppPage() {
  const { t, lang } = useI18n();
  const [sent, setSent] = useState(false);

  const backToApp = (idToken: string) => {
    setSent(true);
    window.location.href = `${APP_GOOGLE_RETURN_URL}#id_token=${encodeURIComponent(
      idToken
    )}`;
  };

  return (
    <AuthShell
      title={t('signin.googleAppTitle')}
      subtitle={t('signin.googleAppText')}
    >
      {!APP_GOOGLE_RETURN_URL ? (
        <p className="text-sm text-gray-500">{t('signin.googleAppOff')}</p>
      ) : sent ? (
        <p className="text-sm text-gray-600">{t('signin.googleAppSent')}</p>
      ) : (
        <GoogleSignInButton onCredential={backToApp} locale={lang} />
      )}
    </AuthShell>
  );
}
