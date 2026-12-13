'use client';
/**
 * Demo mode only (NEXT_PUBLIC_MOCK=1): the demo accounts on the sign-in page. Tapping one fills in
 * the ID and password. Renders nothing against a real backend.
 */
import { MOCK_MODE } from '@/lib/mock/core';
import { DEMO_PASSWORD } from '@/lib/mock/people';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const ACCOUNTS = [
  { id: 'hr.admin', role: 'demo.roleHr' },
  { id: 'manager', role: 'demo.roleManager' },
  { id: 'employee', role: 'demo.roleEmployee' },
  { id: 'ceo', role: 'demo.roleCeo' }
];

export default function DemoAccounts({
  onPick
}: {
  onPick: (id: string, password: string) => void;
}) {
  const { t } = useI18n();
  if (!MOCK_MODE) return null;
  return (
    <div className="mb-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-3 dark:border-indigo-500/30 dark:bg-indigo-500/10">
      <p className="text-sm font-semibold text-indigo-900 dark:text-indigo-100">
        {t('demo.title')}
      </p>
      <p className="mt-0.5 text-xs text-indigo-800/80 dark:text-indigo-200/80">
        {t('demo.hint', { password: DEMO_PASSWORD })}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {ACCOUNTS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => onPick(a.id, DEMO_PASSWORD)}
            className="rounded-xl bg-white px-3 py-2 text-left shadow-sm ring-1 ring-indigo-100 transition hover:ring-indigo-300 dark:bg-gray-900 dark:ring-indigo-500/20"
          >
            <span className="block text-sm font-medium text-gray-900 dark:text-white">
              {t(a.role)}
            </span>
            <span className="block font-mono text-xs text-gray-500">
              {a.id}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
