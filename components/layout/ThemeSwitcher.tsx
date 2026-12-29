'use client';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** Light / dark / same as device, as a segmented control (same look as LanguageSwitcher). */
export default function ThemeSwitcher() {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const options = [
    ['light', Sun, t('common.themeLight')],
    ['dark', Moon, t('common.themeDark')],
    ['system', Monitor, t('common.themeSystem')]
  ] as const;
  return (
    <div
      role="radiogroup"
      aria-label={t('common.theme')}
      className="flex items-center rounded-full border border-gray-200 bg-white p-0.5 shadow-sm dark:border-gray-700 dark:bg-gray-800"
    >
      {options.map(([value, Icon, label]) => {
        const active = (theme || 'system') === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => setTheme(value)}
            className={cn(
              'flex h-9 w-10 items-center justify-center rounded-full transition-colors',
              active
                ? 'bg-primary text-primary-foreground'
                : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'
            )}
          >
            <Icon className="h-4 w-4" />
          </button>
        );
      })}
    </div>
  );
}
