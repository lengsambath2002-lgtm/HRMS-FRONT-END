'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Input,
  Select,
  SelectItem,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Tooltip
} from '@nextui-org/react';
import { ListSkeleton } from '@/components/ui/skeletons';
import toast from 'react-hot-toast';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDateTime } from '@/lib/i18n/tableKm';
import { usePhone } from '@/lib/device';
import {
  Company,
  PlatformAdmin,
  addPlatformAdmin,
  errorMessage,
  listPlatformAdmins,
  lookupPlatformAdmin,
  removePlatformAdmin
} from '@/features/employees/api/management';

/** Who can manage every company on E-HRMS. Stored in the app, not in configuration. */
export default function PlatformAdmins({
  companies,
  onChange
}: {
  companies: Company[];
  /** Called after someone is added or removed (e.g. to reload the activity list) */
  onChange?: () => void;
}) {
  const { t, lang } = useI18n();
  const phone = usePhone();
  const [admins, setAdmins] = useState<PlatformAdmin[]>([]);
  const [loading, setLoading] = useState(true);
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
    } catch (e) {
      toast.error(errorMessage(e, t('plat.admins.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  /** Look the person up first, then ask: this is the most powerful role on the platform. */
  const add = async () => {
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
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (a: PlatformAdmin) => {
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

  const active = companies.filter((c) => c.status === 'ACTIVE');
  const lastOne = admins.length <= 1;

  const removeButton = (a: PlatformAdmin) => {
    const button = (
      <Button
        size="sm"
        color="danger"
        variant="light"
        isDisabled={busy || lastOne}
        onPress={() => remove(a)}
      >
        {t('plat.admins.remove')}
      </Button>
    );
    // a disabled button gets no hover events: the wrapper carries the tooltip
    return lastOne ? (
      <Tooltip content={t('plat.admins.lastOne')}>
        <span tabIndex={0} aria-label={t('plat.admins.lastOne')}>
          {button}
        </span>
      </Tooltip>
    ) : (
      button
    );
  };

  const nameOf = (a: PlatformAdmin) => (
    <>
      <div className="font-medium">
        {a.fullName || a.userId}{' '}
        {a.me && (
          <span className="text-xs text-gray-500">{t('plat.admins.you')}</span>
        )}
      </div>
      <div className="text-xs text-gray-500">{a.email}</div>
    </>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 rounded-xl border border-gray-200 p-4 dark:border-white/10 sm:flex-row sm:flex-wrap sm:items-end">
        <Select
          className="sm:max-w-xs"
          size="sm"
          label={t('plat.admins.company')}
          selectedKeys={orgId ? [orgId] : []}
          onChange={(e) => setOrgId(e.target.value)}
        >
          {active.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.name}
            </SelectItem>
          ))}
        </Select>
        <Input
          className="sm:max-w-xs"
          size="sm"
          label={t('plat.admins.loginId')}
          value={userId}
          onValueChange={setUserId}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <Button
          color="primary"
          className="bg-[#596AF4] text-white"
          isLoading={busy}
          onPress={add}
        >
          {t('plat.admins.add')}
        </Button>
      </div>

      {loading && admins.length === 0 ? (
        <ListSkeleton rows={3} columns={phone ? 1 : 5} />
      ) : phone ? (
        <ul className="divide-y rounded-xl border border-gray-200 dark:divide-white/10 dark:border-white/10">
          {admins.map((a) => (
            <li
              key={`${a.orgId}:${a.userId}`}
              className="flex items-start justify-between gap-2 p-3 text-sm"
            >
              <div className="min-w-0">
                {nameOf(a)}
                <div className="mt-1 text-xs text-gray-500">
                  <span className="font-mono">{a.userId}</span> ·{' '}
                  {a.companyName || a.orgId}
                </div>
                <div className="text-xs text-gray-500">
                  {t('plat.admins.colLast')}: {fmt(a.lastLoginAt)}
                </div>
              </div>
              {removeButton(a)}
            </li>
          ))}
        </ul>
      ) : (
        <Table aria-label={t('plat.admins.title')} removeWrapper isStriped>
          <TableHeader>
            <TableColumn>{t('plat.admins.colName')}</TableColumn>
            <TableColumn>{t('plat.admins.colLogin')}</TableColumn>
            <TableColumn>{t('plat.admins.colCompany')}</TableColumn>
            <TableColumn>{t('plat.admins.colLast')}</TableColumn>
            <TableColumn align="end"> </TableColumn>
          </TableHeader>
          <TableBody
            isLoading={loading}
            emptyContent={loading ? ' ' : t('plat.admins.empty')}
          >
            {admins.map((a) => (
              <TableRow key={`${a.orgId}:${a.userId}`}>
                <TableCell>{nameOf(a)}</TableCell>
                <TableCell className="font-mono text-xs">{a.userId}</TableCell>
                <TableCell>{a.companyName || a.orgId}</TableCell>
                <TableCell>{fmt(a.lastLoginAt)}</TableCell>
                <TableCell>
                  <div className="flex justify-end">{removeButton(a)}</div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
