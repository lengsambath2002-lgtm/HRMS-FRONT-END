'use client';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const Approval = () => {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const { t } = useI18n();

  useEffect(() => {
    const token = localStorage.getItem('tid');
    if (token) {
      router.push('/');
    } else {
      setChecking(false);
    }
  }, []);

  if (checking) {
    return null;
  }
  return (
    <section className="relative z-10 flex min-h-screen items-start justify-start overflow-hidden ">
      <div className="mx-auto mt-40 w-full max-w-xl overflow-hidden rounded-lg border dark:border dark:bg-background">
        <h1 className="border-b bg-[#E5E5E5] py-3 text-center text-[16px] font-bold text-gray-600 dark:border dark:bg-transparent dark:text-white">
          {t('approval.title')}
        </h1>
        <div className="p-5 text-gray-800 dark:text-white">
          <p className="text-gray-500 dark:text-white">
            {t('approval.sent')}
          </p>
          <p className="mt-3 text-gray-500 dark:text-white">
            {t('approval.next')}
          </p>
        </div>
      </div>
    </section>
  );
};

export default Approval;
