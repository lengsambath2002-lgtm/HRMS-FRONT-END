'use client';
/**
 * One person (NextUI modal, a bottom sheet on phones): sign-in state with the next step, work
 * (unit · center, position, role), approvers (level 1 and 2), contact and the leave left this year.
 * Edit / Transfer / Deactivate are handed back to the page, which closes this window first.
 */
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import { ArrowRight2 } from 'iconsax-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { PersonAvatar } from '@/features/requests/components/requestRows';
import { REQUEST_MODAL_CLASSES } from '@/features/requests/components/modalLook';
import { listUserMoreDetail } from '@/features/employees/api/userManage';
import type { Employee } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';
import {
  Approver,
  SignInState,
  UnitNode,
  approversFrom,
  signInOf,
  unitLine
} from './employeeParts';

export type DetailAction =
  | 'edit'
  | 'addEmail'
  | 'createLogin'
  | 'newPassword'
  | 'org'
  | 'deactivate'
  | 'activate';

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  const empty = value === null || value === undefined || value === '';
  return (
    <div className="grid grid-cols-[minmax(6.5rem,38%)_1fr] gap-3 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-sm text-foreground">
        {empty ? <span className="text-muted-foreground">—</span> : value}
      </dd>
    </div>
  );
}

function Block({
  title,
  hint,
  children
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="space-y-1">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground [&:lang(km)]:normal-case [&:lang(km)]:tracking-normal">
        {title}
      </h3>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <dl className="divide-y divide-border">{children}</dl>
    </section>
  );
}

export default function EmployeeDetail({
  person,
  units,
  approvers,
  onClose,
  onAction
}: {
  person: Employee | null;
  units: Map<number, UnitNode>;
  /** approvers from the list (shown until this person's own reply arrives) */
  approvers?: Approver[];
  onClose: () => void;
  onAction: (e: Employee, a: DetailAction) => void;
}) {
  const { t, lang } = useI18n();
  const [more, setMore] = useState<{
    approvers: Approver[];
    leave: Record<string, number> | null;
  } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setMore(null);
    setFailed(false);
    if (!person) return;
    let live = true;
    listUserMoreDetail(person.id)
      .then((r: any) => {
        if (!live) return;
        const p = r?.data?.payload || {};
        setMore({
          approvers: approversFrom(
            p.managers ?? p.user?.managerUserDto?.managers
          ),
          leave: p.leaveType || null
        });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [person]);

  const e = person;
  const s = e ? signInOf(e) : null;
  const line = e ? unitLine(units, e.departmentId) : null;
  const list = more?.approvers ?? approvers;
  const date = (d?: string) =>
    d && /^\d{4}-\d{2}-\d{2}/.test(d)
      ? formatDate(new Date(d.slice(0, 10) + 'T00:00:00'), lang, {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        })
      : d || '';

  // the one main next step for this person's sign-in
  const main: { label: string; action: DetailAction } | null =
    s === 'noEmail'
      ? { label: t('empm.act.addEmail'), action: 'addEmail' }
      : s === 'noLogin'
      ? { label: t('empm.act.createLogin'), action: 'createLogin' }
      : s === 'locked' || s === 'tempPassword'
      ? { label: t('empm.act.newPassword'), action: 'newPassword' }
      : null;

  const explain = e
    ? t(`empm.detail.${s}`, {
        name: e.fullName,
        id: e.userId,
        email: e.email || ''
      })
    : '';

  const leave = more?.leave;
  const leaveTiles = leave
    ? (
        [
          ['annual', leave.annual_leave_available],
          ['sick', leave.sick_leave_available],
          ['special', leave.special_leave_available]
        ] as [string, number | undefined][]
      ).filter(([, v]) => typeof v === 'number')
    : [];

  return (
    <Modal
      isOpen={!!person}
      onOpenChange={(o) => !o && onClose()}
      size="xl"
      placement="auto"
      scrollBehavior="inside"
      classNames={REQUEST_MODAL_CLASSES}
    >
      <ModalContent>
        {e && (
          <>
            <ModalHeader className="flex items-start gap-3 pr-12">
              <PersonAvatar
                name={e.fullName}
                photo={(e as any).profilePhoto}
                size={48}
              />
              <div className="min-w-0 flex-1">
                <span className="block break-words text-lg font-semibold leading-snug text-foreground">
                  {e.fullName}
                </span>
                <span className="mt-0.5 block break-words text-sm font-normal text-muted-foreground">
                  {[e.position, line?.unit].filter(Boolean).join(' · ') ||
                    e.userId}
                </span>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  {e.roleName && <Badge tone="brand">{e.roleName}</Badge>}
                  {e.employeeNo && (
                    <Badge tone="neutral">
                      {t('emp.numberShort', { n: e.employeeNo })}
                    </Badge>
                  )}
                  <Link
                    href={`/admin/ums/${e.id}?user_type=user_approval`}
                    className="inline-flex min-h-8 items-center gap-0.5 rounded px-1 text-sm font-medium text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {t('empm.detail.fullProfile')}
                    <ArrowRight2 size={14} color="currentColor" aria-hidden />
                  </Link>
                </div>
              </div>
            </ModalHeader>
            <ModalBody className="space-y-5">
              {/* sign-in: where they stand and the next step */}
              <section
                aria-label={t('empm.detail.signIn')}
                className="rounded-xl border border-border bg-gray-50 p-3 dark:bg-white/5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <SignInState e={e} withNext={false} />
                    <p className="text-sm text-secondary-fg">{explain}</p>
                  </div>
                  {main && (
                    <Button
                      size="sm"
                      className="max-sm:min-h-11 max-sm:w-full"
                      variant={
                        main.action === 'newPassword' ? 'secondary' : 'primary'
                      }
                      onClick={() => onAction(e, main.action)}
                    >
                      {main.label}
                    </Button>
                  )}
                </div>
              </section>

              <Block title={t('empm.detail.work')}>
                <Row
                  label={t('empm.unit')}
                  value={
                    line?.unit
                      ? line.parent
                        ? `${line.unit} · ${line.parent}`
                        : line.unit
                      : e.departmentName
                  }
                />
                <Row label={t('emp.position')} value={e.position} />
                <Row label={t('emp.role')} value={e.roleName} />
                <Row label={t('empm.detail.loginId')} value={e.userId} />
                <Row label={t('empm.detail.hired')} value={date(e.hiredDate)} />
              </Block>

              <Block
                title={t('empm.detail.approvers')}
                hint={t('empm.detail.approversHint')}
              >
                {[0, 1].map((i) => (
                  <Row
                    key={i}
                    label={
                      i === 0 ? t('empm.detail.first') : t('empm.detail.second')
                    }
                    value={
                      list === undefined && !failed ? (
                        <Skeleton className="h-4 w-32" />
                      ) : list?.[i]?.name ? (
                        list[i].name
                      ) : (
                        <span className="text-muted-foreground">
                          {t('empm.detail.notSet')}
                        </span>
                      )
                    }
                  />
                ))}
              </Block>

              <Block title={t('empm.detail.contact')}>
                <Row label={t('emp.email')} value={e.email} />
                <Row label={t('emp.phone')} value={e.phone} />
              </Block>

              {(leaveTiles.length > 0 || (!more && !failed)) && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground [&:lang(km)]:normal-case [&:lang(km)]:tracking-normal">
                    {t('empm.detail.leave')}
                  </h3>
                  <dl className="grid grid-cols-3 gap-2">
                    {more
                      ? leaveTiles.map(([k, v]) => (
                          <div
                            key={k}
                            className="rounded-xl border border-border p-3"
                          >
                            <dt className="text-xs text-muted-foreground">
                              {t(`empm.detail.${k}`)}
                            </dt>
                            <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
                              {t('empm.detail.days', { n: v ?? 0 })}
                            </dd>
                          </div>
                        ))
                      : [0, 1, 2].map((i) => (
                          <Skeleton key={i} className="h-16 rounded-xl" />
                        ))}
                  </dl>
                </section>
              )}
              {failed && (
                <p className="text-xs text-muted-foreground">
                  {t('empm.detail.loadFailed')}
                </p>
              )}
            </ModalBody>
            <ModalFooter className="flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:items-center max-sm:[&>*]:min-h-11">
              {e.activeStatus === 'Y' && !(e as any).self ? (
                <Button
                  variant="danger-outline"
                  className="sm:mr-auto"
                  onClick={() => onAction(e, 'deactivate')}
                >
                  {t('emp.actDeactivate')}
                </Button>
              ) : e.activeStatus !== 'Y' ? (
                <Button
                  variant="secondary"
                  className="sm:mr-auto"
                  onClick={() => onAction(e, 'activate')}
                >
                  {t('emp.actActivate')}
                </Button>
              ) : (
                <span className="hidden sm:mr-auto sm:block" />
              )}
              {e.activeStatus === 'Y' && (
                <Button variant="secondary" onClick={() => onAction(e, 'org')}>
                  {t('emp.actOrg')}
                </Button>
              )}
              <Button onClick={() => onAction(e, 'edit')}>
                {t('common.edit')}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
