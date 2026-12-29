'use client';
/** HR: employees' requests to change personal details. Approve applies the new value; reject needs a reason. */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { UserEdit } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Textarea } from '@/components/ui/textarea';
import { statusTone } from '@/lib/ui/status';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { FilterChips } from '@/components/lists/ListControls';
import {
  approveProfileChange,
  listProfileChanges,
  ProfileChange,
  rejectProfileChange
} from '@/features/profile/api/profile';
import { errorMessage } from '@/features/employees/api/management';
import { confirmAction } from '@/components/ui/confirm';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { fmtDay } from '@/lib/listFormat';

type Filter = 'PENDING' | 'APPROVED' | 'REJECTED' | 'ALL';

const refreshBadges = () =>
  typeof window !== 'undefined' &&
  window.dispatchEvent(new Event('cohr:hr-badges'));

/** title / above: when shown as a tab of the Approvals page (its name, and the tab switch). */
export default function ProfileChangesReview({
  title,
  above
}: { title?: string; above?: React.ReactNode } = {}) {
  const { t, lang } = useI18n();
  const [filter, setFilter] = useState<Filter>('PENDING');
  const [rows, setRows] = useState<ProfileChange[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejecting, setRejecting] = useState<ProfileChange | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  // shown in the list (with Retry) instead of an empty list
  const [error, setError] = useState<string | null>(null);
  // the reason was left empty on Reject
  const [reasonError, setReasonError] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r: any = await listProfileChanges(filter === 'ALL' ? '' : filter);
      setRows(r.data.payload || []);
    } catch (e) {
      const msg = t('list.loadFailed', { msg: errorMessage(e) });
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [filter, t]);

  useEffect(() => {
    load();
  }, [load]);

  const show = useCallback(
    (field: string, v?: string | null) => {
      if (v === null || v === undefined || v === '') return '—';
      if (field === 'dateOfBirth') return fmtDay(v, lang);
      if (field === 'topikLevel') return v.replace('LEVEL_', 'TOPIK ');
      return v;
    },
    [lang]
  );

  const approve = async (c: ProfileChange) => {
    if (
      !(await confirmAction(
        t('pc.approveConfirm', {
          name: c.employee?.name || '',
          field: t(`profile.f.${c.field}`),
          v: show(c.field, c.newValue)
        })
      ))
    )
      return;
    try {
      await approveProfileChange(c.id);
      toast.success(t('pc.approved'));
      refreshBadges();
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const reject = async () => {
    if (!rejecting) return;
    if (!reason.trim()) {
      setReasonError(true);
      return toast.error(t('pc.reasonNeeded'));
    }
    setBusy(true);
    try {
      await rejectProfileChange(rejecting.id, reason.trim());
      toast.success(t('pc.rejected'));
      setRejecting(null);
      setReasonError(false);
      setReason('');
      refreshBadges();
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const columns: Column<ProfileChange>[] = useMemo(
    () => [
      {
        key: 'who',
        header: t('pc.employee'),
        phone: 'title',
        cell: (c) => (
          <div className="min-w-0">
            <div className="font-medium text-foreground">
              {c.employee?.name}
            </div>
            <div className="line-clamp-1 text-xs text-muted-foreground">
              {[c.employee?.department, c.employee?.position]
                .filter((x) => x && x !== '-')
                .join(' · ')}
            </div>
          </div>
        )
      },
      {
        key: 'status',
        header: t('my.status'),
        phone: 'aside',
        cell: (c) => (
          // waiting for HR = the same tone as a waiting request everywhere else
          <Badge
            tone={statusTone(
              'request',
              c.status === 'PENDING' ? 'WAITING' : c.status
            )}
            nowrap
          >
            {t(`profile.s.${c.status}`)}
          </Badge>
        )
      },
      {
        key: 'field',
        header: t('pc.detail'),
        phone: 'line',
        cell: (c) => t(`profile.f.${c.field}`)
      },
      {
        key: 'change',
        header: t('pc.change'),
        phone: 'line',
        cell: (c) => (
          <span className="break-words">
            <span className="text-muted-foreground line-through">
              {show(c.field, c.oldValue)}
            </span>{' '}
            <span aria-hidden>→</span>{' '}
            <b className="font-semibold text-foreground">
              {show(c.field, c.newValue)}
            </b>
          </span>
        )
      },
      {
        key: 'note',
        header: t('pc.note'),
        phone: 'line',
        cell: (c) =>
          c.status === 'REJECTED' && c.decisionNote
            ? t('profile.hrNote', { note: c.decisionNote })
            : c.note || '—'
      },
      {
        key: 'when',
        header: t('pc.sent'),
        phone: 'line',
        className: 'whitespace-nowrap tabular-nums text-muted-foreground',
        cell: (c) => fmtDay(c.createdAt?.slice(0, 10), lang)
      }
    ],
    [t, lang, show]
  );

  const closeReject = () => {
    setRejecting(null);
    setReasonError(false);
  };

  return (
    <PageShell width="full">
      <PageHeader
        icon={<UserEdit size={22} color="currentColor" variant="Bold" />}
        title={title ?? t('nav.profilechanges')}
        subtitle={t('pc.subtitle')}
      />
      {above}
      <FilterChips
        label={t('my.status')}
        value={filter}
        onChange={setFilter}
        options={(['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as Filter[]).map(
          (k) => ({
            key: k,
            label: k === 'ALL' ? t('list.all') : t(`profile.s.${k}`),
            count: k === filter && !loading ? rows.length : undefined
          })
        )}
      />
      <ResponsiveList
        rows={rows}
        columns={columns}
        rowKey={(c) => c.id}
        loading={loading}
        error={error}
        onRetry={load}
        empty={filter === 'PENDING' ? t('pc.nonePending') : t('pc.none')}
        emptyIcon={<UserEdit size={40} color="currentColor" />}
        actions={[
          {
            label: t('pc.approve'),
            show: (c) => c.status === 'PENDING',
            inline: 'solid',
            onPress: approve,
            ariaLabel: (c) => `${t('pc.approve')}: ${c.employee?.name}`
          },
          {
            // opens a dialog for the reason: the ellipsis says a step follows
            label: t('pc.rejectEllipsis'),
            danger: true,
            show: (c) => c.status === 'PENDING',
            inline: 'outline',
            onPress: (c) => {
              setReason('');
              setReasonError(false);
              setRejecting(c);
            },
            ariaLabel: (c) => `${t('pc.reject')}: ${c.employee?.name}`
          }
        ]}
      />

      <Dialog open={!!rejecting} onOpenChange={(o) => !o && closeReject()}>
        <DialogContent size="sm">
          {rejecting && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {t('pc.rejectTitle', {
                    name: rejecting.employee?.name || ''
                  })}
                </DialogTitle>
                <DialogDescription>
                  {t(`profile.f.${rejecting.field}`)}:{' '}
                  {show(rejecting.field, rejecting.newValue)}
                </DialogDescription>
              </DialogHeader>
              <DialogBody>
                <FormField
                  label={t('pc.reasonLabel')}
                  required
                  help={t('pc.reasonPh')}
                  error={reasonError ? t('pc.reasonNeeded') : undefined}
                >
                  <Textarea
                    autoFocus
                    rows={4}
                    value={reason}
                    maxLength={300}
                    onChange={(e) => {
                      setReason(e.target.value);
                      if (e.target.value.trim()) setReasonError(false);
                    }}
                  />
                </FormField>
              </DialogBody>
              <DialogFooter>
                <Button variant="secondary" onClick={closeReject}>
                  {t('common.cancel')}
                </Button>
                <Button
                  variant="danger"
                  loading={busy}
                  disabled={busy}
                  onClick={reject}
                >
                  {t('pc.reject')}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </PageShell>
  );
}
