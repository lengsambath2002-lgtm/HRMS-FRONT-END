'use client';
/**
 * One sent request form: what was asked, who approves (in order) and what happened. The approver whose
 * turn it is (or HR) approves or rejects here, with an optional comment; the sender may cancel while open.
 */
import { useState } from 'react';
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Textarea
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { RequestStatus } from '@/components/lists/ListControls';
import { confirmAction } from '@/components/ui/confirm';
import { fmtDay } from '@/lib/listFormat';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { errorMessage } from '@/features/employees/api/management';
import {
  cancelFormRequest,
  decideFormRequest,
  FormRequest,
  FormRequestStatus
} from '@/features/requests/api/forms';
import { FormIcon } from './formLook';
import FormAnswers from './FormAnswers';

/** The leave lists' status words: Waiting, In approval, Approved, Rejected, Cancelled. */
export const listStatus = (s: FormRequestStatus) =>
  s === 'PENDING'
    ? 'REQUEST'
    : s === 'IN_APPROVAL'
    ? 'PENDING'
    : s === 'APPROVED'
    ? 'ACCEPTED'
    : s;

export default function FormRequestDialog({
  request: r,
  onClose,
  onChanged
}: {
  request: FormRequest | null;
  onClose: () => void;
  /** after a decision or cancel: the fresh request */
  onChanged: (next: FormRequest) => void;
}) {
  const { t, lang } = useI18n();
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState<'APPROVED' | 'REJECTED' | 'CANCEL' | null>(
    null
  );

  const decide = async (decision: 'APPROVED' | 'REJECTED') => {
    if (!r) return;
    setBusy(decision);
    try {
      const res = await decideFormRequest(r.id, decision, comment);
      toast.success(
        t(
          decision === 'APPROVED'
            ? 'forms.review.approved'
            : 'forms.review.rejected',
          {
            name: r.user.fullName
          }
        )
      );
      setComment('');
      onChanged(res.data.payload);
    } catch (e) {
      toast.error(errorMessage(e, t('forms.review.failed')));
    } finally {
      setBusy(null);
    }
  };

  const cancel = async () => {
    if (!r) return;
    if (
      !(await confirmAction(t('forms.my.cancelConfirm'), {
        confirmLabel: t('forms.my.cancel')
      }))
    )
      return;
    setBusy('CANCEL');
    try {
      const res = await cancelFormRequest(r.id);
      toast.success(t('forms.my.cancelled'));
      onChanged(res.data.payload);
    } catch (e) {
      toast.error(errorMessage(e, t('forms.review.failed')));
    } finally {
      setBusy(null);
    }
  };

  const open = r?.status === 'PENDING' || r?.status === 'IN_APPROVAL';
  const when = (d?: string | null) => (d ? fmtDay(d.slice(0, 10), lang) : '');

  return (
    <Modal
      isOpen={!!r}
      onOpenChange={(open) => !open && onClose()}
      placement="center"
      size="2xl"
      scrollBehavior="inside"
    >
      <ModalContent>
        {r && (
          <>
            <ModalHeader className="flex items-center gap-3">
              <FormIcon icon={null} color={r.formColor} size={36} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold">{r.formName}</p>
                <p className="text-xs font-normal text-gray-500">
                  {r.mine
                    ? t('forms.my.sentOn', { date: when(r.submittedAt) })
                    : t('forms.review.from', {
                        name: r.user.fullName,
                        date: when(r.submittedAt)
                      })}
                </p>
              </div>
              <RequestStatus status={listStatus(r.status)} />
            </ModalHeader>
            <ModalBody className="space-y-5">
              {!r.mine && (r.user.department || r.user.position) && (
                <p className="-mt-2 text-sm text-gray-500">
                  {[r.user.department, r.user.position]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              <FormAnswers fields={r.fields} values={r.values} />

              {r.appliedNote && (
                <p className="rounded-xl bg-green-50 px-3 py-2 text-sm text-green-800 dark:bg-green-500/10 dark:text-green-300">
                  {t('forms.review.applied')} {r.appliedNote}
                </p>
              )}

              <section>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
                  {t('forms.review.approvers')}
                </h3>
                {r.steps.length === 0 ? (
                  <p className="text-sm text-gray-500">
                    {t('forms.review.hrDecides')}
                  </p>
                ) : (
                  <ol className="space-y-2">
                    {r.steps.map((s) => (
                      <li
                        key={s.level}
                        className="flex items-start gap-3 text-sm"
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                            s.decision === 'APPROVED'
                              ? 'bg-green-100 text-green-700'
                              : s.decision === 'REJECTED'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-gray-100 text-gray-500 dark:bg-gray-800'
                          }`}
                        >
                          {s.decision === 'APPROVED'
                            ? '✓'
                            : s.decision === 'REJECTED'
                            ? '✕'
                            : s.level}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium text-gray-900 dark:text-white">
                            {s.name}
                          </p>
                          <p className="text-xs text-gray-500">
                            {s.decision
                              ? `${t(
                                  s.decision === 'APPROVED'
                                    ? 'forms.review.didApprove'
                                    : 'forms.review.didReject'
                                )} · ${when(s.decidedAt)}`
                              : open
                              ? t('forms.review.waiting')
                              : t('forms.review.notNeeded')}
                          </p>
                          {s.comment && (
                            <p className="mt-0.5 text-gray-600 dark:text-gray-300">
                              “{s.comment}”
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
                {r.decidedBy &&
                  !r.steps.some(
                    (s) => s.name === r.decidedBy && s.decision
                  ) && (
                    <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
                      {t('forms.review.decidedBy', {
                        name: r.decidedBy,
                        date: when(r.decidedAt)
                      })}
                      {r.decisionNote ? ` “${r.decisionNote}”` : ''}
                    </p>
                  )}
              </section>

              {r.canDecide && (
                <Textarea
                  label={t('forms.review.comment')}
                  labelPlacement="outside"
                  placeholder={t('forms.review.commentHint')}
                  minRows={2}
                  maxLength={1000}
                  value={comment}
                  onValueChange={setComment}
                />
              )}
            </ModalBody>
            <ModalFooter>
              {r.canCancel && (
                <Button
                  variant="light"
                  color="danger"
                  className="mr-auto"
                  isLoading={busy === 'CANCEL'}
                  onPress={cancel}
                >
                  {t('forms.my.cancel')}
                </Button>
              )}
              <Button variant="light" onPress={onClose}>
                {t('common.close')}
              </Button>
              {r.canDecide && (
                <>
                  <Button
                    variant="bordered"
                    color="danger"
                    isLoading={busy === 'REJECTED'}
                    isDisabled={!!busy}
                    onPress={() => decide('REJECTED')}
                  >
                    {t('review.reject')}
                  </Button>
                  <Button
                    color="primary"
                    className="bg-indigo-600"
                    isLoading={busy === 'APPROVED'}
                    isDisabled={!!busy}
                    onPress={() => decide('APPROVED')}
                  >
                    {t('review.approve')}
                  </Button>
                </>
              )}
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
