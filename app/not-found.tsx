'use client';

import { useRouter } from 'next/navigation';
import { DocumentText } from 'iconsax-react';

import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** 404: same centred layout as app/offline/page.tsx (in the page flow, so it never overlaps the shell). */
export default function NotFound() {
  const router = useRouter();
  const { t } = useI18n();

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 py-10 text-center">
      <span
        aria-hidden
        className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-soft text-primary-text"
      >
        <DocumentText size={32} color="currentColor" />
      </span>
      <p className="text-sm font-semibold tabular-nums text-primary-text">
        404
      </p>
      <h1 className="mt-1 text-2xl font-bold text-foreground">
        {t('notFound.title')}
      </h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        {t('notFound.body')}
      </p>
      <div className="mt-8 flex flex-col-reverse justify-center gap-2 sm:flex-row">
        <Button onClick={() => router.back()} variant="secondary" size="lg">
          {t('notFound.back')}
        </Button>
        <Button onClick={() => router.push('/')} size="lg">
          {t('notFound.home')}
        </Button>
      </div>
    </div>
  );
}
