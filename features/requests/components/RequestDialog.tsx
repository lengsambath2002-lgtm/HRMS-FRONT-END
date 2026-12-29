'use client';
/**
 * One request (leave, overtime, attendance correction or an HR form): what was asked, who approves (in order),
 * who is in copy and what happened. The approver whose turn it is (or HR) approves or rejects with an optional
 * comment; the sender may cancel while it is open, or send a cancelled / rejected one again. HR admins may also
 * change it, send a decided one back to its approvers, or delete it.
 */
import { useEffect, useState } from 'react';
import {
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Textarea
} from '@nextui-org/react';
import { CloseCircle, TickCircle } from 'iconsax-react';
import toast from 'react-hot-toast';
import { useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import { RequestStatus as StatusBadge } from '@/components/lists/ListControls';
import { Button } from '@/components/ui/button';
import { confirmAction } from '@/components/ui/confirm';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/skeletons';
import { TONE_CLASSES, statusTone } from '@/lib/ui/status';
import { fmtDay } from '@/lib/listFormat';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { errorMessage } from '@/features/employees/api/management';
import type { FormValues } from '@/features/requests/api/forms';
import {
  cancelRequest,
  decideRequest,
  deleteRequest,
  editRequest,
  getRequest,
  reopenRequest,
  RequestDetail,
  RequestItem,
  RequestStatus
} from '@/features/requests/api/requests';
import { FormIcon } from './forms/formLook';
import { currentStep, lengthText, useRowWhen } from './requestRows';
import FormAnswers from './forms/FormAnswers';
import { REQUEST_MODAL_CLASSES } from './modalLook';
import FormFiller, { checkValues } from './forms/FormFiller';

/** The list status words (Waiting, In approval, Approved, Rejected, Cancelled). */
export const listStatus = (s: RequestStatus) =>
  s === 'PENDING'
    ? 'REQUEST'
    : s === 'IN_APPROVAL'
    ? 'PENDING'
    : s === 'APPROVED'
    ? 'ACCEPTED'
    : s;

export const isOpenStatus = (s: RequestStatus) =>
  s === 'PENDING' || s === 'IN_APPROVAL';

/** Whose turn it is: the current approver, HR, or (decided) who decided. */
export function withWhom(r: RequestItem, t: (k: string) => string): string {
  if (!isOpenStatus(r.status)) return r.decidedBy ?? '—';
  if (r.waitingForHr) return t('forms.review.hr');
  const turn = r.steps.find((s) => !s.decision);
  return turn
    ? `${turn.approver.fullName ?? turn.approver.loginId ?? ''} (${
        turn.level
      }/${r.steps.length})`
    : t('forms.review.hr');
}

/** HR admin (may edit, reopen and delete any request of the company). */
export function useIsHr() {
  const roles = useSelector((s: RootState) => s.usersLMS.userRole);
  return Array.isArray(roles) && roles.includes('HR_ADMIN');
}

type Busy =
  | 'APPROVED'
  | 'REJECTED'
  | 'CANCEL'
  | 'REOPEN'
  | 'DELETE'
  | 'SAVE'
  | null;

export default function RequestDialog({
  id,
  preview,
  onClose,
  onChanged,
  onDeleted,
  onSendAgain
}: {
  /** the request to show (null: closed) */
  id: number | null;
  /** the list's row, shown until the full request has loaded */
  preview?: RequestItem | null;
  onClose: () => void;
  /** after a decision, cancel, edit or reopen: the fresh request */
  onChanged?: (next: RequestDetail) => void;
  onDeleted?: (id: number) => void;
  /** the sender's "Send again" for a cancelled or rejected request */
  onSendAgain?: (r: RequestItem) => void;
}) {
  const { t, lang } = useI18n();
  const isHr = useIsHr();
  const [detail, setDetail] = useState<RequestDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [editing, setEditing] = useState<FormValues | null>(null);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  // the history is open by default: "what happened to my request" is the question people come with
  const [showHistory, setShowHistory] = useState(true);
  const whenOf = useRowWhen();

  useEffect(() => {
    setDetail(null);
    setLoadError(null);
    setComment('');
    setEditing(null);
    setReason('');
    setShowHistory(true);
    if (id == null) return;
    let alive = true;
    getRequest(id)
      .then((res) => alive && setDetail(res.data.payload))
      .catch(
        (e) => alive && setLoadError(errorMessage(e, t('req.loadOneFailed')))
      );
    return () => {
      alive = false;
    };
  }, [id, t]);

  const r: RequestItem | null =
    detail ?? (preview && preview.id === id ? preview : null);

  const done = (next: RequestDetail) => {
    setDetail(next);
    onChanged?.(next);
  };

  const run = async (
    kind: Exclude<Busy, null>,
    fn: () => Promise<{ data: { payload: RequestDetail } }>,
    okText: string
  ) => {
    setBusy(kind);
    try {
      const res = await fn();
      toast.success(okText);
      done(res.data.payload);
      return true;
    } catch (e) {
      toast.error(errorMessage(e, t('forms.review.failed')));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const name = r?.employee?.fullName || r?.employee?.loginId || '';

  const decide = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!r) return;
    const ok = await run(
      decision,
      () => decideRequest(r.id, decision, comment.trim()),
      t(
        decision === 'APPROVED'
          ? 'forms.review.approved'
          : 'forms.review.rejected',
        { name }
      )
    );
    if (ok) setComment('');
  };

  const cancel = async () => {
    if (!r) return;
    if (
      !(await confirmAction(t('forms.my.cancelConfirm'), {
        confirmLabel: t('forms.my.cancel')
      }))
    )
      return;
    await run('CANCEL', () => cancelRequest(r.id), t('forms.my.cancelled'));
  };

  const reopen = async () => {
    if (!r) return;
    if (
      !(await confirmAction(t('req.reopenConfirm', { name }), {
        confirmLabel: t('req.reopen')
      }))
    )
      return;
    await run(
      'REOPEN',
      () => reopenRequest(r.id, comment.trim() || undefined),
      t('req.reopened')
    );
  };

  const remove = async () => {
    if (!r) return;
    if (
      !(await confirmAction(t('req.deleteConfirm', { name }), {
        confirmLabel: t('leaveAct.delete'),
        danger: true
      }))
    )
      return;
    setBusy('DELETE');
    try {
      const res = await deleteRequest(r.id);
      toast.success(res.data?.message || t('req.deleted'));
      onDeleted?.(r.id);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, t('forms.review.failed')));
    } finally {
      setBusy(null);
    }
  };

  const saveEdit = async () => {
    if (!r || !editing) return;
    const errs = checkValues(r.fields, editing, t);
    setEditErrors(errs);
    if (Object.keys(errs).length) return;
    const ok = await run(
      'SAVE',
      () => editRequest(r.id, editing, reason.trim() || undefined),
      t('req.edited')
    );
    if (ok) {
      setEditing(null);
      setReason('');
    }
  };

  const open = !!r && isOpenStatus(r.status);
  const when = (d?: string | null) => (d ? fmtDay(d.slice(0, 10), lang) : '');
  const canDelete = isHr && !!r && !r.mine;

  /** Section heading: one style for every block of the dialog (§4.2). */
  const heading = (text: string) => (
    <h3 className="mb-2 text-sm font-semibold text-foreground">{text}</h3>
  );

  return (
    <Modal
      isOpen={id != null}
      onOpenChange={(o) => !o && onClose()}
      // bottom sheet on phones, centred window from sm up (Dialog spec §3.5)
      placement="auto"
      size="2xl"
      scrollBehavior="inside"
      classNames={REQUEST_MODAL_CLASSES}
    >
      <ModalContent>
        {!r ? (
          <>
            <ModalHeader className="sr-only">{t('forms.view')}</ModalHeader>
            <ModalBody className="py-10">
              {loadError ? (
                <ErrorState compact message={loadError} />
              ) : (
                <div className="flex justify-center">
                  <Spinner label={t('list.loading')} />
                </div>
              )}
            </ModalBody>
          </>
        ) : (
          <>
            <ModalHeader className="flex items-start gap-3 pr-12">
              <FormIcon icon={null} color={r.formColor} size={40} />
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-lg font-semibold leading-snug text-foreground">
                  {r.formName}
                </p>
                <p className="mt-0.5 text-sm font-normal text-muted-foreground">
                  {r.mine
                    ? t('forms.my.sentOn', { date: when(r.submittedAt) })
                    : t('forms.review.from', {
                        name,
                        date: when(r.submittedAt)
                      })}
                </p>
                <div className="mt-2">
                  <StatusBadge status={listStatus(r.status)} />
                </div>
              </div>
            </ModalHeader>
            <ModalBody className="space-y-5">
              {!r.mine && (r.employee?.department || r.employee?.position) && (
                <p className="-mt-2 text-sm text-secondary-fg">
                  {[r.employee.department, r.employee.position]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              {(r.kind === 'LEAVE' || r.kind === 'OVERTIME') && (
                // the two facts an approver checks first: when, and how long
                <dl className="grid grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-primary-soft px-4 py-3">
                    <dt className="text-xs font-medium text-primary-text">
                      {t('rq.when')}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                      {whenOf(r)}
                    </dd>
                  </div>
                  <div className="rounded-2xl bg-primary-soft px-4 py-3">
                    <dt className="text-xs font-medium text-primary-text">
                      {t('rq.howLong')}
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold tabular-nums text-foreground">
                      {lengthText(r, t) || '—'}
                    </dd>
                  </div>
                </dl>
              )}

              {editing ? (
                <section className="space-y-4">
                  <p className="text-sm text-muted-foreground">
                    {t('req.editHint')}
                  </p>
                  <FormFiller
                    fields={r.fields}
                    values={editing}
                    onChange={setEditing}
                    errors={editErrors}
                  />
                  <Input
                    label={t('req.editReason')}
                    labelPlacement="outside"
                    variant="bordered"
                    placeholder=" "
                    maxLength={500}
                    value={reason}
                    onValueChange={setReason}
                  />
                </section>
              ) : (
                <FormAnswers fields={r.fields} values={r.values} />
              )}

              {r.appliedNote && (
                <p className="rounded-2xl bg-success-soft px-4 py-3 text-sm text-success-text">
                  {t('forms.review.applied')} {r.appliedNote}
                </p>
              )}

              <section>
                {heading(t('forms.review.approvers'))}
                {open && currentStep(r) && (
                  <p className="mb-3 flex flex-wrap items-center gap-x-2 rounded-lg bg-info-soft px-3 py-2 text-sm text-info-text">
                    <span className="font-medium">
                      {r.canDecide && !r.mine
                        ? t('rq.yourTurn')
                        : t('rq.nowWaiting', { name: currentStep(r)!.name })}
                    </span>
                    {r.steps.length > 1 && (
                      <span className="tabular-nums">
                        ·{' '}
                        {t('rq.stepOf', {
                          n: currentStep(r)!.level,
                          m: currentStep(r)!.total
                        })}
                      </span>
                    )}
                  </p>
                )}
                {r.steps.length === 0 ? (
                  <p className="text-sm text-secondary-fg">
                    {t('forms.review.hrDecides')}
                  </p>
                ) : (
                  <ol className="relative space-y-3">
                    {r.steps.map((s, i) => {
                      // the bubble uses the same tone as the status chips
                      const tone = s.decision
                        ? statusTone('request', s.decision)
                        : 'neutral';
                      return (
                        <li
                          key={s.level}
                          className="relative flex items-start gap-3 text-sm"
                        >
                          {i < r.steps.length - 1 && (
                            <span
                              aria-hidden
                              className="absolute left-[13px] top-8 h-[calc(100%-1.25rem)] w-px bg-border"
                            />
                          )}
                          <span
                            aria-hidden
                            className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${TONE_CLASSES[tone]}`}
                          >
                            {s.decision === 'APPROVED' ? (
                              <TickCircle
                                size={16}
                                color="currentColor"
                                variant="Bold"
                              />
                            ) : s.decision === 'REJECTED' ? (
                              <CloseCircle
                                size={16}
                                color="currentColor"
                                variant="Bold"
                              />
                            ) : (
                              s.level
                            )}
                          </span>
                          <div className="min-w-0 pt-0.5">
                            <p className="font-medium text-foreground">
                              {s.approver.fullName ?? s.approver.loginId}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {s.decision
                                ? `${t(
                                    s.decision === 'APPROVED'
                                      ? 'forms.review.didApprove'
                                      : 'forms.review.didReject'
                                  )} · ${when(s.decidedAt)}${
                                    s.actedBy
                                      ? ` · ${t('req.actedBy', {
                                          name: s.actedBy.fullName ?? ''
                                        })}`
                                      : ''
                                  }`
                                : open
                                ? t('forms.review.waiting')
                                : t('forms.review.notNeeded')}
                            </p>
                            {s.comment && (
                              <p className="mt-1 text-secondary-fg">
                                “{s.comment}”
                              </p>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
                {open && r.waitingForHr && r.steps.length > 0 && (
                  <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-sm text-warning-text">
                    {t('req.waitingForHr')}
                  </p>
                )}
                {r.decidedBy &&
                  !r.steps.some(
                    (s) => s.approver.fullName === r.decidedBy && s.decision
                  ) && (
                    <p className="mt-3 text-sm text-secondary-fg">
                      {t('forms.review.decidedBy', {
                        name: r.decidedBy,
                        date: when(r.decidedAt)
                      })}
                      {r.decisionNote ? ` “${r.decisionNote}”` : ''}
                    </p>
                  )}
              </section>

              {!!detail?.cc?.length && (
                <section>
                  {heading(t('req.cc'))}
                  <p className="text-sm text-secondary-fg">
                    {detail.cc
                      .map((p) => p.fullName || p.loginId)
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </section>
              )}

              {!!detail?.events?.length && (
                <section>
                  <button
                    type="button"
                    onClick={() => setShowHistory((v) => !v)}
                    className="-mx-2 inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-foreground hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:bg-white/5"
                    aria-expanded={showHistory}
                  >
                    {t('rq.timeline')}
                    <span className="font-normal text-muted-foreground">
                      ({detail.events.length})
                    </span>
                    <span
                      aria-hidden
                      className={`ml-1 text-muted-foreground transition-transform ${
                        showHistory ? 'rotate-180' : ''
                      }`}
                    >
                      ▾
                    </span>
                  </button>
                  {showHistory && (
                    <ol className="mt-2 space-y-0">
                      {detail.events.map((e, i) => {
                        const tone =
                          e.action === 'APPROVED'
                            ? 'bg-success-text'
                            : e.action === 'REJECTED'
                            ? 'bg-danger-text'
                            : e.action === 'CANCELLED'
                            ? 'bg-gray-400'
                            : 'bg-primary';
                        const last = i === detail.events.length - 1;
                        return (
                          <li
                            key={e.id}
                            className="relative flex gap-3 pb-3 text-sm"
                          >
                            {!last && (
                              <span
                                aria-hidden
                                className="absolute left-[5px] top-4 h-[calc(100%-0.75rem)] w-px bg-border"
                              />
                            )}
                            <span
                              aria-hidden
                              className={`relative mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-2 ring-background ${tone}`}
                            />
                            <div className="min-w-0">
                              <p className="text-foreground">
                                <span className="font-medium">
                                  {t(`req.event.${e.action}`)}
                                </span>
                                {e.actor?.fullName
                                  ? ` · ${e.actor.fullName}`
                                  : ''}
                              </p>
                              <p className="text-xs tabular-nums text-muted-foreground">
                                {when(e.at)} {e.at?.slice(11, 16)}
                              </p>
                              {e.reason && (
                                <p className="mt-1 break-words rounded-lg bg-gray-50 px-3 py-2 text-secondary-fg dark:bg-white/5">
                                  “{e.reason}”
                                </p>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </section>
              )}

              {!editing && (r.canDecide || detail?.canReopen) && (
                <Textarea
                  label={t('forms.review.comment')}
                  labelPlacement="outside"
                  variant="bordered"
                  placeholder={t('forms.review.commentHint')}
                  minRows={2}
                  maxLength={1000}
                  value={comment}
                  onValueChange={setComment}
                />
              )}
            </ModalBody>
            <ModalFooter className="flex flex-wrap items-center gap-2">
              {editing ? (
                <>
                  <Button variant="secondary" onClick={() => setEditing(null)}>
                    {t('common.cancel')}
                  </Button>
                  <Button loading={busy === 'SAVE'} onClick={saveEdit}>
                    {t('req.saveEdit')}
                  </Button>
                </>
              ) : (
                <>
                  {/* secondary and destructive actions on the left, the decision on the right */}
                  <div className="flex w-full flex-wrap gap-1 sm:mr-auto sm:w-auto">
                    {r.canCancel && (
                      <Button
                        variant="ghost"
                        className="text-danger-text"
                        loading={busy === 'CANCEL'}
                        onClick={cancel}
                      >
                        {t('forms.my.cancel')}
                      </Button>
                    )}
                    {r.mine &&
                      onSendAgain &&
                      (r.status === 'CANCELLED' || r.status === 'REJECTED') && (
                        <Button
                          variant="ghost"
                          onClick={() => {
                            onSendAgain(r);
                            onClose();
                          }}
                        >
                          {t('leaveAct.sendAgain')}
                        </Button>
                      )}
                    {detail?.canEdit && (
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setEditErrors({});
                          setEditing({ ...(r.values ?? {}) });
                        }}
                      >
                        {t('req.edit')}
                      </Button>
                    )}
                    {detail?.canReopen && (
                      <Button
                        variant="ghost"
                        loading={busy === 'REOPEN'}
                        onClick={reopen}
                      >
                        {t('req.reopen')}
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        className="text-danger-text"
                        loading={busy === 'DELETE'}
                        onClick={remove}
                      >
                        {t('leaveAct.delete')}
                      </Button>
                    )}
                  </div>
                  {r.canDecide ? (
                    <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
                      <Button
                        variant="danger-outline"
                        loading={busy === 'REJECTED'}
                        disabled={!!busy}
                        onClick={() => decide('REJECTED')}
                      >
                        {t('review.reject')}
                      </Button>
                      <Button
                        loading={busy === 'APPROVED'}
                        disabled={!!busy}
                        onClick={() => decide('APPROVED')}
                      >
                        {t('review.approve')}
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="secondary"
                      className="w-full sm:w-auto"
                      onClick={onClose}
                    >
                      {t('common.close')}
                    </Button>
                  )}
                </>
              )}
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
