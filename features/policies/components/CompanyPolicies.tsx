'use client';
import React, { useCallback, useEffect, useState } from 'react';
import { Input } from '@nextui-org/react';
import toast from 'react-hot-toast';
import { CloseCircle, Google } from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import { getBranding, saveBranding } from '@/hooks/useBranding';
import { FormSkeleton } from '@/components/ui/skeletons';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Who may use "Sign in with Google". The default work schedule is set in Attendance operations → Work schedules. */
export default function CompanyPolicies() {
  const { t } = useI18n();
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [domains, setDomains] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoadError(null);
    setLoaded(false);
    getBranding()
      .then((b) => {
        const p = b.data?.payload || {};
        setDomains(p.googleDomains || []);
        setSaved(p.googleDomains || []);
      })
      .catch((e) => {
        const msg = errorMessage(e, t('pol.google.loadFailed'));
        setLoadError(msg);
        toast.error(msg);
      })
      .finally(() => setLoaded(true));
  }, [t]);
  useEffect(load, [load]);

  const addDomain = () => {
    const d = draft.trim().toLowerCase().replace(/^@/, '');
    if (!d) return;
    if (!DOMAIN.test(d))
      return toast.error(t('pol.google.badDomain', { domain: d }));
    if (!domains.includes(d)) setDomains([...domains, d]);
    setDraft('');
  };

  const save = async () => {
    setSaving(true);
    try {
      // Only the domains are sent, so the company's default schedule is left as it is.
      const res = await saveBranding({ googleDomains: domains });
      setSaved(res.data.payload?.googleDomains || []);
      toast.success(t('pol.google.saved'));
    } catch (e) {
      toast.error(errorMessage(e, t('pol.google.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) return <FormSkeleton fields={1} className="max-w-xl" />;
  if (loadError) return <ErrorState message={loadError} onRetry={load} />;
  const changed = domains.join(',') !== saved.join(',');

  return (
    <Card className="max-w-2xl">
      <div className="flex items-start gap-3 border-b border-border p-4 sm:p-5">
        <span
          aria-hidden
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary"
        >
          <Google size={20} color="currentColor" variant="Bold" />
        </span>
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-foreground">
            {t('pol.google.title')}
          </h3>
          <p className="text-sm text-muted-foreground">
            {t('pol.google.help')}
          </p>
        </div>
      </div>

      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex items-end gap-2">
          <Input
            variant="bordered"
            labelPlacement="outside"
            label={t('pol.google.domain')}
            placeholder="acme.com"
            value={draft}
            onValueChange={setDraft}
            onKeyDown={(e) =>
              e.key === 'Enter' && (e.preventDefault(), addDomain())
            }
            classNames={{ base: 'min-w-0 flex-1' }}
          />
          <Button type="button" variant="secondary" onClick={addDomain}>
            {t('pol.google.add')}
          </Button>
        </div>
        <div
          className="flex flex-wrap gap-2"
          aria-label={t('pol.google.list')}
          role="group"
        >
          {domains.length === 0 ? (
            <span className="text-sm text-muted-foreground">
              {t('pol.google.any')}
            </span>
          ) : (
            domains.map((d) => (
              <span
                key={d}
                className="inline-flex min-h-8 items-center gap-1 rounded-full bg-primary-soft py-0.5 pl-3 pr-1 text-sm font-medium text-primary-text"
              >
                @{d}
                <button
                  type="button"
                  onClick={() => setDomains(domains.filter((x) => x !== d))}
                  aria-label={t('pol.google.remove', { domain: d })}
                  className="relative flex h-7 w-7 items-center justify-center rounded-full transition-colors duration-150 before:absolute before:-inset-1.5 hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/10"
                >
                  <CloseCircle size={16} color="currentColor" aria-hidden />
                </button>
              </span>
            ))
          )}
        </div>
      </div>

      <div className="flex justify-end border-t border-border p-4 sm:px-5">
        <Button
          type="button"
          disabled={!changed}
          loading={saving}
          onClick={save}
        >
          {t('pol.google.save')}
        </Button>
      </div>
    </Card>
  );
}
