'use client';

import React from 'react';
import ThemeProvider from './ThemeToggle/theme-provider';
import { SessionProvider } from 'next-auth/react';
import { Provider as ReduxProvider } from 'react-redux';
import { store } from '@/app/service/Redux/store/store';
import { NextUIProvider } from '@nextui-org/react';
import { LanguageProvider, useI18n } from '@/lib/i18n/LanguageProvider';

/** NextUI date and number formats follow the chosen language. */
function LocalizedNextUI({ children }: { children: React.ReactNode }) {
  const { lang } = useI18n();
  return (
    <NextUIProvider locale={lang === 'km' ? 'km-KH' : 'en-GB'}>
      {children}
    </NextUIProvider>
  );
}

export default function Providers({
  children,
  session // Add session prop
}: {
  children: React.ReactNode;
  session?: any; // Adjust type as needed
}) {
  return (
    <ReduxProvider store={store}>
      <ThemeProvider
        attribute="class"
        // defaultTheme="system"
        enableSystem
        disableTransitionOnChange
        storageKey="theme-preference"
      >
        <LanguageProvider>
          <LocalizedNextUI>
            <SessionProvider session={session}>{children}</SessionProvider>
          </LocalizedNextUI>
        </LanguageProvider>
      </ThemeProvider>
    </ReduxProvider>
  );
}
