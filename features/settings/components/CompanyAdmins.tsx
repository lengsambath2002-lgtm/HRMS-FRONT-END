'use client';
/** Company admins (full HR access): add an employee, remove one. The company always keeps one. */
import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { ShieldTick, Trash, UserAdd } from 'iconsax-react';
import {
  addAdmin,
  CompanyAdmin,
  listAdmins,
  removeAdmin
} from '@/features/profile/api/profile';
import {
  Employee,
  errorMessage,
  listEmployees
} from '@/features/employees/api/management';
import { confirmAction } from '@/components/ui/confirm';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { PanelSkeleton } from '@/components/ui/skeletons';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
import { SearchBox } from '@/components/lists/RequestFilters';

export default function CompanyAdmins() {
  const { t } = useI18n();
  const [admins, setAdmins] = useState<CompanyAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Employee[]>([]);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const r: any = await listAdmins();
      setAdmins(r.data.payload || []);
    } catch (e) {
      const msg = errorMessage(e);
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // search active employees while typing
  useEffect(() => {
    if (!adding) return;
    const h = setTimeout(async () => {
      try {
        const r: any = await listEmployees({
          q: q.trim() || undefined,
          status: 'Y'
        });
        const list: Employee[] =
          r.data.payload?.content ?? r.data.payload ?? [];
        const ids = new Set(admins.map((a) => a.loginId));
        setFound(list.filter((e) => !ids.has(e.userId)).slice(0, 8));
      } catch {
        setFound([]);
      }
    }, 250);
    return () => clearTimeout(h);
  }, [q, adding, admins]);

  const add = async (e: Employee) => {
    if (!(await confirmAction(t('admins.addConfirm', { name: e.fullName }))))
      return;
    setBusy(true);
    try {
      const r: any = await addAdmin(e.userId);
      setAdmins(r.data.payload || []);
      setAdding(false);
      setQ('');
      toast.success(t('admins.added', { name: e.fullName }));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (a: CompanyAdmin) => {
    const msg = a.you
      ? t('admins.removeSelfConfirm')
      : t('admins.removeConfirm', { name: a.name });
    if (!(await confirmAction(msg, { danger: true }))) return;
    setBusy(true);
    try {
      const r: any = await removeAdmin(a.loginId);
      toast.success(t('admins.removed', { name: a.name }));
      if (a.you) {
        // no admin rights any more: reload so menus follow
        window.location.href = '/';
        return;
      }
      setAdmins(r.data.payload || []);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const onlyOne = admins.length <= 1;

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <ShieldTick
              size={20}
              color="currentColor"
              variant="Bold"
              className="text-primary"
              aria-hidden
            />
            {t('admins.title')}
          </h3>
          <p className="text-sm text-muted-foreground">{t('admins.hint')}</p>
        </div>
        {!adding && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setAdding(true)}
            className="shrink-0"
          >
            <UserAdd size={18} color="currentColor" aria-hidden />
            {t('admins.add')}
          </Button>
        )}
      </div>

      {adding && (
        <div className="mb-3 rounded-2xl bg-primary-soft p-3">
          <div className="flex flex-wrap gap-2">
            <SearchBox
              value={q}
              onChange={setQ}
              placeholder={t('admins.searchPh')}
              label={t('admins.searchPh')}
              autoFocus
              className="min-w-0 flex-1"
            />
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setAdding(false);
                setQ('');
              }}
            >
              {t('common.cancel')}
            </Button>
          </div>
          <ul className="mt-2 divide-y divide-border" aria-live="polite">
            {found.map((e) => (
              <li
                key={e.id}
                className="flex items-center justify-between gap-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <div className="break-words font-medium text-foreground">
                    {e.fullName}
                  </div>
                  <div className="break-words text-xs text-muted-foreground">
                    {[e.departmentName, e.position, e.roleName]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  disabled={busy}
                  onClick={() => add(e)}
                  className="shrink-0"
                  aria-label={`${t('admins.make')}: ${e.fullName}`}
                >
                  {t('admins.make')}
                </Button>
              </li>
            ))}
            {!found.length && (
              <li className="py-2 text-sm text-muted-foreground">
                {t('admins.noMatch')}
              </li>
            )}
          </ul>
        </div>
      )}

      {loading ? (
        <PanelSkeleton rows={2} bare className="py-2.5" />
      ) : loadError && !admins.length ? (
        <ErrorState compact message={loadError} onRetry={load} />
      ) : (
        <ul className="divide-y divide-border">
          {admins.map((a) => (
            <li
              key={a.loginId}
              className="flex min-h-12 items-center justify-between gap-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                  <span className="break-words">{a.name}</span>
                  {a.you && <Badge tone="neutral">{t('admins.you')}</Badge>}
                </div>
                <div className="break-words text-xs text-muted-foreground">
                  {[a.department, a.position, a.email]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
              <Button
                type="button"
                variant="danger-outline"
                size="sm"
                disabled={busy || onlyOne}
                onClick={() => remove(a)}
                aria-label={`${t('admins.remove')}: ${a.name}`}
                aria-describedby={onlyOne ? 'admins-last-one' : undefined}
                className="shrink-0"
              >
                <Trash size={16} color="currentColor" aria-hidden />
                {t('admins.remove')}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {onlyOne && !loading && (
        <p id="admins-last-one" className="mt-2 text-xs text-muted-foreground">
          {t('admins.lastOne')}
        </p>
      )}
    </Card>
  );
}
