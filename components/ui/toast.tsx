'use client';
/**
 * Toast: the app's one way to report a result (saved, sent, approved, failed).
 *
 * How to use:
 *   import { toast } from '@/components/ui/toast';   // same object as react-hot-toast
 *   toast.success(t('my.saved'));  toast.error(errorMessage(e));
 *
 * Text always comes from t() (or the API error helpers). `<AppToaster />` is mounted once in
 * app/layout.tsx: top-center, below the top bar (safe-area aware), token colours, success 3 s,
 * error 6 s. react-hot-toast gives each toast role="status" / aria-live, so results are announced.
 */
import React from 'react';
import { Toaster, toast } from 'react-hot-toast';

export { toast };

export function AppToaster() {
  return (
    <Toaster
      position="top-center"
      containerStyle={{
        top: 'calc(4.5rem + env(safe-area-inset-top))',
        zIndex: 80
      }}
      toastOptions={{
        className:
          'text-sm rounded-2xl shadow-lg border border-border !bg-background !text-foreground',
        style: { maxWidth: 'min(28rem, calc(100vw - 2rem))' },
        success: {
          duration: 3000,
          iconTheme: { primary: '#047857', secondary: '#FFFFFF' }
        },
        error: {
          duration: 6000,
          iconTheme: { primary: '#DC2626', secondary: '#FFFFFF' }
        }
      }}
    />
  );
}

export default AppToaster;
