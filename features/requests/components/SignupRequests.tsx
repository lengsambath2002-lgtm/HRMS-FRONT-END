'use client';
/**
 * Sign-up requests (HR), as a tab of the Approvals page: people who signed up and wait for an
 * account. Approve creates the employee and the login in one step (POST /v1/auth/approve-request);
 * Reject removes the request. Accounts and locked accounts stay in Employee Management → Accounts.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Profile2User } from 'iconsax-react';
import toast from 'react-hot-toast';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import ResponsiveList, { Column } from '@/components/lists/ResponsiveList';
import { SearchBox } from '@/components/lists/RequestFilters';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/confirm';
import {
  approveSignupRequest,
  getListUsers,
  notifyTemporaryPassword,
  removeUserRequest
} from '@/lib/api/ihttp';
import { APPROVAL_EVENT, refreshUmsPendingCount } from '@/lib/deviceRefresh';
import { invalidateShared } from '@/lib/sharedRequest';
import { fmtDay } from '@/lib/listFormat';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { useUserSession } from '@/features/auth/api/UserSession';
import { errorMessage } from '@/features/employees/api/management';

type Signup = {
  userId: string;
  loginId?: string;
  flnm?: string;
  eml?: string;
  clph_NO?: string;
  dvsn_CD?: string;
  dvsn_NM?: string;
  jbcl_NM?: string;
  emp_NO?: string;
  prfl_PHTG?: string | null;
  use_INTT_ID?: string;
  createdAt?: string;
  isUsed?: string;
};

const loginOf = (s: Signup) => s.loginId || s.userId;

export default function SignupRequests({
  title,
  above
}: {
  title?: string;
  above?: React.ReactNode;
}) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const { userSessionCustom } = useUserSession();
  const [rows, setRows] = useState<Signup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      invalidateShared('badge:users');
      const r: any = await getListUsers();
      setRows(
        ((r?.data?.payload ?? []) as Signup[]).filter((u) => u.isUsed === 'N')
      );
    } catch (e) {
      setError(errorMessage(e, t('signupReq.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  const changed = () => {
    refreshUmsPendingCount();
    window.dispatchEvent(new Event(APPROVAL_EVENT));
    load();
  };

  const approve = async (s: Signup) => {
    setBusy(true);
    try {
      const body = {
        userId: loginOf(s),
        status: 'Y',
        activeStatus: 'Y',
        use_INTT_ID: s.use_INTT_ID || userSessionCustom?.use_intt_id,
        eml: s.eml,
        dvsn_NM: s.dvsn_NM,
        prfl_PHTG: s.prfl_PHTG || '',
        jbcl_NM: s.jbcl_NM,
        clph_NO: s.clph_NO,
        flnm: s.flnm,
        dvsn_CD: s.dvsn_CD || 'DEFAULT_DEPT',
        clph_NTNL_CD: '+855',
        emp_NO: s.emp_NO || '',
        etr_DT: new Date().toISOString().slice(0, 10).replace(/-/g, '')
      };
      const res: any = await approveSignupRequest(body);
      // the temporary password: emailed, or shown here when the email could not be sent
      notifyTemporaryPassword(res?.data?.payload, s.flnm);
      toast.success(t('signupReq.approved', { name: s.flnm || loginOf(s) }));
      changed();
    } catch (e) {
      toast.error(errorMessage(e, t('signupReq.approveFailed')));
    } finally {
      setBusy(false);
    }
  };

  const reject = async (s: Signup) => {
    const name = s.flnm || loginOf(s);
    if (
      !(await confirmAction(t('signupReq.rejectConfirm', { name }), {
        title: t('signupReq.rejectTitle'),
        confirmLabel: t('signupReq.reject'),
        danger: true
      }))
    )
      return;
    setBusy(true);
    try {
      await removeUserRequest(loginOf(s));
      toast.success(t('signupReq.rejected', { name }));
      changed();
    } catch (e) {
      toast.error(errorMessage(e, t('signupReq.rejectFailed')));
    } finally {
      setBusy(false);
    }
  };

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? rows.filter((s) =>
          [s.flnm, s.eml, loginOf(s), s.dvsn_NM]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))
        )
      : rows;
  }, [rows, query]);

  const columns: Column<Signup>[] = [
    {
      key: 'name',
      header: t('review.employee'),
      phone: 'title',
      cell: (s) => (
        <div className="min-w-0">
          <div className="font-medium text-foreground">
            {s.flnm || loginOf(s)}
          </div>
          <div className="break-all text-xs text-muted-foreground">
            {s.eml || loginOf(s)}
          </div>
        </div>
      )
    },
    {
      key: 'dept',
      header: t('review.department'),
      cell: (s) => s.dvsn_NM || '—'
    },
    {
      key: 'position',
      header: t('signupReq.position'),
      cell: (s) => s.jbcl_NM || '—'
    },
    {
      key: 'phone',
      header: t('signupReq.phone'),
      className: 'whitespace-nowrap tabular-nums',
      cell: (s) => s.clph_NO || '—'
    },
    {
      key: 'applied',
      header: t('signupReq.applied'),
      phone: 'aside',
      className: 'whitespace-nowrap tabular-nums text-muted-foreground',
      cell: (s) => (s.createdAt ? fmtDay(s.createdAt.slice(0, 10), lang) : '—')
    }
  ];

  return (
    <PageShell width="full">
      <PageHeader
        icon={<Profile2User size={22} color="currentColor" variant="Bold" />}
        title={title ?? t('signupReq.title')}
        subtitle={t('signupReq.subtitle')}
        actions={
          <Button
            variant="secondary"
            onClick={() => router.push('/admin/employees?tab=accounts')}
          >
            {t('signupReq.openAccounts')}
            <ArrowRight size={16} color="currentColor" aria-hidden />
          </Button>
        }
      />
      {above}
      <SearchBox
        value={query}
        onChange={setQuery}
        placeholder={t('review.search')}
        className="md:max-w-sm"
      />
      <ResponsiveList
        rows={shown}
        columns={columns}
        rowKey={(s) => loginOf(s)}
        loading={loading}
        error={error}
        onRetry={load}
        empty={query ? t('list.noneWithStatus') : t('signupReq.none')}
        emptyIcon={
          query ? undefined : <Profile2User size={40} color="currentColor" />
        }
        // the buttons stay in place while one request is being decided (no layout jump);
        // a second press during that time is ignored
        actions={[
          {
            label: t('signupReq.approve'),
            ariaLabel: (s) =>
              t('review.approveOne', { name: s.flnm || loginOf(s) }),
            inline: 'solid',
            onPress: (s) => !busy && approve(s)
          },
          {
            label: t('signupReq.reject'),
            ariaLabel: (s) =>
              t('review.rejectOne', { name: s.flnm || loginOf(s) }),
            inline: 'outline',
            danger: true,
            onPress: (s) => !busy && reject(s)
          }
        ]}
      />
    </PageShell>
  );
}
