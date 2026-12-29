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
    <div className="rounded-2xl border border-indigo-200 bg-primary-soft p-3 dark:border-indigo-500/30">
      <p className="text-sm font-semibold text-primary-text">
        {t('demo.title')}
      </p>
      <p className="mt-0.5 text-xs text-secondary-fg">
        {t('demo.hint', { password: DEMO_PASSWORD })}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {ACCOUNTS.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => onPick(a.id, DEMO_PASSWORD)}
            className="min-h-12 rounded-lg border border-border bg-background px-3 py-2 text-left transition-colors duration-150 hover:border-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="block text-sm font-medium text-foreground">
              {t(a.role)}
            </span>
            <span className="block font-mono text-xs text-muted-foreground">
              {a.id}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
