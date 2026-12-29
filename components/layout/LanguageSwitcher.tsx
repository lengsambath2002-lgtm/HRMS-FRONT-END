'use client';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { LANGUAGES } from '@/lib/i18n/messages';

/** English / Khmer switch shown in the top bar. */
export default function LanguageSwitcher() {
  const { lang, setLang, t } = useI18n();
  return (
    <div
      role="radiogroup"
      aria-label={t('common.language')}
      className="flex items-center rounded-full border border-gray-200 bg-white p-0.5 shadow-sm dark:border-gray-700 dark:bg-gray-800"
    >
      {LANGUAGES.map((l) => {
        const active = lang === l.code;
        return (
          <button
            key={l.code}
            type="button"
            role="radio"
            aria-checked={active}
            title={l.label}
            onClick={() => setLang(l.code)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
              active
                ? 'bg-primary text-primary-foreground'
                : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
            }`}
          >
            {l.short}
          </button>
        );
      })}
    </div>
  );
}
