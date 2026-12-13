'use client';
import React, { useEffect, useState } from 'react';
import { Button, Chip, Input } from '@nextui-org/react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/features/employees/api/management';
import { getBranding, saveBranding } from '@/hooks/useBranding';
import { FormSkeleton } from '@/components/ui/skeletons';

const DOMAIN = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

/** Who may use "Sign in with Google". The default work schedule is set in Attendance operations → Work schedules. */
export default function CompanyPolicies() {
  const [loaded, setLoaded] = useState(false);
  const [domains, setDomains] = useState<string[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getBranding()
      .then((b) => {
        const p = b.data?.payload || {};
        setDomains(p.googleDomains || []);
        setSaved(p.googleDomains || []);
      })
      .catch((e) =>
        toast.error(errorMessage(e, 'Could not load company settings.'))
      )
      .finally(() => setLoaded(true));
  }, []);

  const addDomain = () => {
    const d = draft.trim().toLowerCase().replace(/^@/, '');
    if (!d) return;
    if (!DOMAIN.test(d))
      return toast.error(`"${d}" is not an email domain (e.g. acme.com).`);
    if (!domains.includes(d)) setDomains([...domains, d]);
    setDraft('');
  };

  const save = async () => {
    setSaving(true);
    try {
      // Only the domains are sent, so the company's default schedule is left as it is.
      const res = await saveBranding({ googleDomains: domains });
      setSaved(res.data.payload?.googleDomains || []);
      toast.success('Settings saved');
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save settings.'));
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) return <FormSkeleton fields={1} className="max-w-xl" />;
  const changed = domains.join(',') !== saved.join(',');

  return (
    <div className="max-w-xl space-y-6">
      <div>
        <p className="mb-1 text-sm font-medium">Sign in with Google</p>
        <p className="mb-2 text-xs text-gray-500">
          Only Google accounts from these email domains can sign in to your
          company. Leave empty to allow any Google account whose email belongs
          to an employee.
        </p>
        <div className="flex gap-2">
          <Input
            size="sm"
            aria-label="Email domain"
            placeholder="acme.com"
            value={draft}
            onValueChange={setDraft}
            onKeyDown={(e) =>
              e.key === 'Enter' && (e.preventDefault(), addDomain())
            }
          />
          <Button size="sm" variant="flat" color="primary" onPress={addDomain}>
            Add
          </Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {domains.length === 0 ? (
            <span className="text-xs text-gray-400">Any domain</span>
          ) : (
            domains.map((d) => (
              <Chip
                key={d}
                size="sm"
                variant="flat"
                onClose={() => setDomains(domains.filter((x) => x !== d))}
              >
                @{d}
              </Chip>
            ))
          )}
        </div>
      </div>

      <Button
        color="primary"
        isDisabled={!changed}
        isLoading={saving}
        onPress={save}
      >
        Save settings
      </Button>
    </div>
  );
}
