'use client';

import { useRouter } from 'next/navigation';
import { WifiOff } from 'lucide-react';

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
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <WifiOff className="mb-4 h-12 w-12 text-gray-400" aria-hidden />
      <h1 className="text-2xl font-bold">{t('offline.title')}</h1>
      <p className="mt-2 max-w-md text-sm text-gray-500 dark:text-gray-400">
        {t('offline.body')}
      </p>
      <div className="mt-8 flex justify-center gap-2">
        <Button onClick={retry} size="lg">
          {t('offline.retry')}
        </Button>
        <Button onClick={() => router.replace('/')} variant="ghost" size="lg">
          {t('offline.home')}
        </Button>
      </div>
    </div>
  );
}
