'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Add, InfoCircle } from 'iconsax-react';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/select';
import { FormField } from '@/components/ui/form-field';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDateTime } from '@/lib/i18n/tableKm';
import {
  Company,
  PlatformAdmin,
  addPlatformAdmin,
  errorMessage,
  listPlatformAdmins,
  lookupPlatformAdmin,
  removePlatformAdmin,
  searchCompanies
} from '@/features/employees/api/management';

/** The server returns at most 100 companies per page. */
const PICKER_PAGE = 100;
/** Safety stop for the picker: 20 pages = 2000 active companies. */
const PICKER_MAX_PAGES = 20;

/**
 * Every ACTIVE company, for the "add a platform admin" picker. Loaded on its own, so the picker
 * works on first open whatever status tab or page the company list shows.
 */
async function loadActiveCompanies(): Promise<Company[]> {
  const all: Company[] = [];
  for (let page = 0; page < PICKER_MAX_PAGES; page++) {
    const r = await searchCompanies({
      status: 'ACTIVE',
      page,
      size: PICKER_PAGE
    });
    const body = r.data?.payload || {};
    all.push(...((body.content as Company[]) || []));
    const pages = body.pagination?.total_pages || 1;
    if (page + 1 >= pages) break;
  }
  return all.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
}

/** Who can manage every company on E-HRMS. Stored in the app, not in configuration. */
export default function PlatformAdmins({
  companies,
  onChange
}: {
  /** optional: shown in the picker until the full list of active companies has loaded */
  companies?: Company[];
  /** Called after someone is added or removed (e.g. to reload the activity list) */
  onChange?: () => void;
}) {
  const { t, lang } = useI18n();
  const [admins, setAdmins] = useState<PlatformAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [options, setOptions] = useState<Company[] | null>(null);
  const [orgId, setOrgId] = useState('');
  const [userId, setUserId] = useState('');
  const [busy, setBusy] = useState(false);

  const fmt = (d?: string) =>
    d ? formatDateTime(new Date(d), lang) : t('plat.admins.never');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listPlatformAdmins();
      setAdmins(res.data?.payload || []);
      setLoadError(null);
    } catch (e) {
      setLoadError(errorMessage(e, t('plat.admins.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  // the company picker's options: every active company, on first open
  useEffect(() => {
    let live = true;
    loadActiveCompanies()
      .then((list) => live && setOptions(list))
      .catch((e) => {
        if (!live) return;
        setOptions([]);
        toast.error(errorMessage(e, t('plat.loadFailed')));
      });
    return () => {
      live = false;
    };
  }, [t]);

  const active =
    options ?? (companies || []).filter((c) => c.status === 'ACTIVE');

  /** Look the person up first, then ask: this is the most powerful role on the platform. */
  const add = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (busy) return;
    const id = userId.trim();
    if (!orgId || !id) return toast.error(t('plat.admins.fill'));
    setBusy(true);
    try {
      const found = (await lookupPlatformAdmin(orgId, id)).data?.payload;
      const name = found?.fullName || found?.userId || id;
      if (!found?.active) return toast.error(t('plat.admins.notActive'));
      if (found.platformAdmin)
        return toast.error(t('plat.admins.already', { name }));
      const ok = await confirmAction(
        t('plat.admins.grantConfirm', {
          name,
          id: found.userId,
          company: found.companyName || orgId
        }),
        {
          title: t('plat.admins.grantTitle'),
          confirmLabel: t('plat.admins.grantOk'),
          danger: true
        }
      );
      if (!ok) return;
      await addPlatformAdmin(orgId, found.userId);
      toast.success(t('plat.admins.added', { name }));
      setUserId('');
      load();
      onChange?.();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (a: PlatformAdmin) => {
    if (busy) return;
    if (
      !(await confirmAction(
        t('plat.admins.removeConfirm', { name: a.fullName || a.userId })
      ))
    )
      return;
    setBusy(true);
    try {
      await removePlatformAdmin(a.orgId, a.userId);
      toast.success(t('plat.admins.removed'));
      load();
      onChange?.();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const lastOne = admins.length <= 1;

  const columns: Column<PlatformAdmin>[] = [
    {
      key: 'name',
      header: t('plat.admins.colName'),
      phone: 'title',
      cell: (a) => (
        <>
          <div className="font-medium text-foreground">
            {a.fullName || a.userId}{' '}
            {a.me && (
              <span className="text-xs font-normal text-muted-foreground">
                {t('plat.admins.you')}
              </span>
            )}
          </div>
          {a.email && (
            <div className="break-all text-xs font-normal text-muted-foreground">
              {a.email}
            </div>
          )}
        </>
      )
    },
    {
      key: 'login',
      header: t('plat.admins.colLogin'),
      cell: (a) => <span className="font-mono text-xs">{a.userId}</span>
    },
    {
      key: 'company',
      header: t('plat.admins.colCompany'),
      cell: (a) => a.companyName || a.orgId
    },
    {
      key: 'last',
      header: t('plat.admins.colLast'),
      cell: (a) => <span className="tabular-nums">{fmt(a.lastLoginAt)}</span>
    }
  ];

  return (
    <div className="space-y-4">
      <form
        onSubmit={add}
        className="grid gap-4 rounded-2xl border border-border bg-background p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end sm:p-5"
      >
        <FormField label={t('plat.admins.company')}>
          <NativeSelect
            value={orgId}
            onChange={(e) => setOrgId(e.target.value)}
            disabled={options === null && active.length === 0}
          >
            <option value="" disabled>
              {options === null ? t('list.loading') : '—'}
            </option>
            {active.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        </FormField>
        <FormField label={t('plat.admins.loginId')}>
          <Input
            value={userId}
            autoComplete="off"
            onChange={(e) => setUserId(e.target.value)}
          />
        </FormField>
        <Button type="submit" loading={busy}>
          {!busy && <Add size={18} color="currentColor" aria-hidden />}
          {t('plat.admins.add')}
        </Button>
      </form>

      {lastOne && admins.length > 0 && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <InfoCircle size={16} color="currentColor" aria-hidden />
          {t('plat.admins.lastOne')}
        </p>
      )}

      <ResponsiveList
        rows={admins}
        columns={columns}
        rowKey={(a) => `${a.orgId}:${a.userId}`}
        loading={loading && admins.length === 0}
        error={loadError}
        onRetry={load}
        empty={t('plat.admins.empty')}
        actions={[
          {
            label: t('plat.admins.remove'),
            danger: true,
            inline: 'outline',
            show: () => !lastOne,
            ariaLabel: (a) =>
              `${t('plat.admins.remove')}: ${a.fullName || a.userId}`,
            onPress: remove
          }
        ]}
      />
    </div>
  );
}
