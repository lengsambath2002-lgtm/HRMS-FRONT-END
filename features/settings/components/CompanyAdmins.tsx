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

export default function CompanyAdmins() {
  const { t } = useI18n();
  const [admins, setAdmins] = useState<CompanyAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Employee[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r: any = await listAdmins();
      setAdmins(r.data.payload || []);
    } catch (e) {
      toast.error(errorMessage(e));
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
    <section className="mb-5 rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-white">
            <ShieldTick size={18} color="#596AF4" variant="Bold" />
            {t('admins.title')}
          </h2>
          <p className="text-xs text-gray-500">{t('admins.hint')}</p>
        </div>
        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <UserAdd size={16} color="currentColor" />
            {t('admins.add')}
          </button>
        )}
      </div>

      {adding && (
        <div className="mb-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 dark:border-indigo-900 dark:bg-indigo-950/20">
          <div className="flex gap-2">
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t('admins.searchPh')}
              aria-label={t('admins.searchPh')}
              className="h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm focus:border-indigo-400 focus:outline-none dark:border-gray-700 dark:bg-gray-900"
            />
            <button
              type="button"
              onClick={() => {
                setAdding(false);
                setQ('');
              }}
              className="rounded-xl border border-gray-200 px-3 text-sm dark:border-gray-700"
            >
              {t('common.cancel')}
            </button>
          </div>
          <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-800">
            {found.map((e) => (
              <li
                key={e.id}
                className="flex items-center justify-between gap-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{e.fullName}</div>
                  <div className="truncate text-xs text-gray-500">
                    {[e.departmentName, e.position, e.roleName]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => add(e)}
                  className="shrink-0 text-sm font-medium text-indigo-600 disabled:opacity-40"
                  aria-label={`${t('admins.make')}: ${e.fullName}`}
                >
                  {t('admins.make')}
                </button>
              </li>
            ))}
            {!found.length && (
              <li className="py-2 text-xs text-gray-500">
                {t('admins.noMatch')}
              </li>
            )}
          </ul>
        </div>
      )}

      {loading ? (
        <PanelSkeleton rows={2} bare className="py-2.5" />
      ) : (
        <ul className="divide-y divide-gray-50 dark:divide-gray-800">
          {admins.map((a) => (
            <li
              key={a.loginId}
              className="flex items-center justify-between gap-3 py-2.5 text-sm"
            >
              <div className="min-w-0">
                <div className="truncate font-medium text-gray-900 dark:text-gray-100">
                  {a.name}
                  {a.you && (
                    <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500 dark:bg-gray-800">
                      {t('admins.you')}
                    </span>
                  )}
                </div>
                <div className="truncate text-xs text-gray-500">
                  {[a.department, a.position, a.email]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
              <button
                type="button"
                disabled={busy || onlyOne}
                title={onlyOne ? t('admins.lastOne') : undefined}
                onClick={() => remove(a)}
                aria-label={`${t('admins.remove')}: ${a.name}`}
                className="inline-flex shrink-0 items-center gap-1 text-sm text-red-600 disabled:cursor-not-allowed disabled:text-gray-300"
              >
                <Trash size={15} color="currentColor" />
                {t('admins.remove')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {onlyOne && !loading && (
        <p className="mt-2 text-xs text-gray-400">{t('admins.lastOne')}</p>
      )}
    </section>
  );
}
