'use client';

import { useRouter } from 'next/navigation';
import { Refresh, Wifi } from 'iconsax-react';

import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** Shown when a request cannot reach the server at all (network error). */
export default function OfflinePage() {
  const router = useRouter();
  const { t } = useI18n();

  const retry = () => {
    // back to the page that failed, which loads its data again
    if (window.history.length > 1) router.back();
    else router.replace('/');
  };

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-5 py-10">
      <div className="w-full max-w-md rounded-2xl border border-border bg-background p-6 text-center shadow-sm sm:p-8">
        <span
          aria-hidden
          className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-warning-soft text-warning-text"
        >
          <Wifi size={32} variant="Bulk" color="currentColor" />
          <span className="absolute -right-1 -top-1 h-4 w-4 rounded-full border-2 border-background bg-red-500" />
        </span>
        <h1 className="text-2xl font-bold leading-snug text-foreground">
          {t('offline.title')}
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {t('offline.body')}
        </p>
        <ul className="mt-5 space-y-2 rounded-xl bg-gray-50 p-4 text-left text-sm leading-6 text-secondary-fg dark:bg-white/[0.03]">
          {[t('offline.tip1'), t('offline.tip2')].map((tip) => (
            <li key={tip} className="flex items-start gap-2.5">
              <span
                aria-hidden
                className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gray-400"
              />
              {tip}
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
          <Button onClick={retry} size="lg" className="w-full sm:flex-1">
            <Refresh size={18} color="currentColor" aria-hidden />
            {t('offline.retry')}
          </Button>
          <Button
            onClick={() => router.replace('/')}
            variant="secondary"
            size="lg"
            className="w-full sm:flex-1"
          >
            {t('offline.home')}
          </Button>
        </div>
      </div>
    </div>
  );
}
