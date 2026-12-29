'use client';
/**
 * Send a request: pick the form (cards: leave, overtime and every other active form), fill it in, send.
 * Leave and overtime have their own dialogs (balances, shifts, holidays, approvers): picking one hands over
 * to `onBuiltIn`. `formId` opens a form straight away (e.g. a link from Attendance to the correction form).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import { ArrowLeft } from 'iconsax-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { IconButton } from '@/components/ui/icon-button';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { errorMessage } from '@/features/employees/api/management';
import {
  FormValues,
  getActiveForms,
  RequestForm
} from '@/features/requests/api/forms';
import { RequestDetail, sendRequest } from '@/features/requests/api/requests';
import { REQUEST_MODAL_CLASSES } from '../modalLook';
import FormFiller, { checkValues } from './FormFiller';
import { FormIcon } from './formLook';

export default function NewFormRequest({
  open,
  onClose,
  onSent,
  formId,
  prefill,
  onBuiltIn
}: {
  open: boolean;
  onClose: () => void;
  onSent: (r: RequestDetail) => void;
  formId?: number | null;
  /** leave or overtime was picked: open its own dialog */
  onBuiltIn?: (kind: 'LEAVE' | 'OVERTIME') => void;
  /** starting answers, e.g. { date } for an attendance correction */
  prefill?: FormValues;
}) {
  const { t } = useI18n();
  const [forms, setForms] = useState<RequestForm[] | null>(null);
  const [form, setForm] = useState<RequestForm | null>(null);
  const [values, setValues] = useState<FormValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  // the forms could not be loaded (shown with Retry instead of "no forms")
  const [loadError, setLoadError] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // Leave/overtime have their own (Radix) dialog. It must open only after this modal has finished
  // closing: two focus traps at once pull focus back and forth until the page crashes
  // ("Maximum call stack size exceeded").
  const pendingBuiltIn = useRef<'LEAVE' | 'OVERTIME' | null>(null);
  const openPendingBuiltIn = useCallback(() => {
    const kind = pendingBuiltIn.current;
    if (!kind) return;
    pendingBuiltIn.current = null;
    onBuiltIn?.(kind);
  }, [onBuiltIn]);

  const loadForms = useCallback(() => {
    setForms(null);
    setLoadError(null);
    getActiveForms()
      .then((r) => {
        const list = r.data.payload ?? [];
        setForms(list);
        const pick = formId
          ? list.find((f) => f.id === formId)
          : list.length === 1 &&
            list[0].kind !== 'LEAVE' &&
            list[0].kind !== 'OVERTIME'
          ? list[0]
          : null;
        if (pick) setForm(pick);
      })
      .catch((err) => {
        setForms([]);
        setLoadError(errorMessage(err, t('forms.my.loadFailed')));
      });
  }, [formId, t]);

  useEffect(() => {
    if (!open) return;
    setForm(null);
    setValues(prefill ?? {});
    setErrors({});
    setTried(false);
    loadForms();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, formId]);

  const send = async () => {
    if (!form) return;
    const e = checkValues(form.fields, values, t);
    setErrors(e);
    setTried(true);
    if (Object.keys(e).length) {
      // move to the first field that needs fixing (after the messages render)
      requestAnimationFrame(
        () =>
          bodyRef.current
            ?.querySelector<HTMLElement>(
              '[aria-invalid="true"], [data-invalid="true"] input'
            )
            ?.focus()
      );
      return;
    }
    setBusy(true);
    try {
      const r = await sendRequest(`form:${form.id}`, values);
      toast.success(t('forms.my.sent', { name: form.name }));
      onSent(r.data.payload);
      onClose();
    } catch (err) {
      toast.error(errorMessage(err, t('forms.my.sendFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={open}
      onOpenChange={(o) => !o && onClose()}
      // bottom sheet on phones, centred window from sm up (Dialog spec §3.5)
      placement="auto"
      size={form ? 'xl' : '2xl'}
      scrollBehavior="inside"
      classNames={REQUEST_MODAL_CLASSES}
      motionProps={{
        // the close animation ended: the focus trap goes away on the next tick
        onAnimationComplete: (definition) => {
          if (definition === 'exit') window.setTimeout(openPendingBuiltIn, 0);
        }
      }}
    >
      <ModalContent>
        <ModalHeader className="flex items-center gap-3 pr-12">
          {form ? (
            <>
              {(forms?.length ?? 0) > 1 && !formId && (
                <IconButton
                  label={t('forms.my.otherForm')}
                  icon={<ArrowLeft size={20} color="currentColor" />}
                  onClick={() => {
                    setForm(null);
                    setErrors({});
                    setTried(false);
                  }}
                  className="-ml-2"
                />
              )}
              <FormIcon icon={form.icon} color={form.color} size={40} />
              <span className="line-clamp-2 min-w-0 text-lg font-semibold leading-snug text-foreground">
                {form.name}
              </span>
            </>
          ) : (
            <span className="text-lg font-semibold text-foreground">
              {t('forms.my.newTitle')}
            </span>
          )}
        </ModalHeader>
        <ModalBody>
          <div ref={bodyRef}>
            {!form ? (
              forms === null ? (
                <div
                  className="grid gap-3 sm:grid-cols-2"
                  role="status"
                  aria-label={t('list.loading')}
                >
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-20 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800"
                    />
                  ))}
                </div>
              ) : loadError ? (
                <ErrorState compact message={loadError} onRetry={loadForms} />
              ) : forms.length === 0 ? (
                <EmptyState compact title={t('forms.my.noForms')} />
              ) : (
                <div className="grid gap-3 pb-2 sm:grid-cols-2">
                  {forms.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        if (
                          onBuiltIn &&
                          (f.kind === 'LEAVE' || f.kind === 'OVERTIME')
                        ) {
                          pendingBuiltIn.current = f.kind;
                          onClose();
                          // fallback when the close animation does not run (reduced motion)
                          window.setTimeout(openPendingBuiltIn, 700);
                          return;
                        }
                        setForm(f);
                        setValues(prefill ?? {});
                      }}
                      className="flex min-h-16 items-start gap-3 rounded-2xl border border-border bg-background p-4 text-left transition-colors duration-150 hover:border-indigo-300 hover:bg-primary-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:hover:border-indigo-500/50"
                    >
                      <FormIcon icon={f.icon} color={f.color} />
                      <span className="min-w-0">
                        <span className="block font-medium text-foreground">
                          {f.name}
                        </span>
                        {f.description && (
                          <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">
                            {f.description}
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )
            ) : (
              <>
                {form.description && (
                  <p className="mb-4 text-sm text-muted-foreground">
                    {form.description}
                  </p>
                )}
                <FormFiller
                  fields={form.fields}
                  values={values}
                  onChange={(next) => {
                    setValues(next);
                    // after a first try, a fixed field loses its message at once
                    if (tried) setErrors(checkValues(form.fields, next, t));
                  }}
                  errors={errors}
                />
              </>
            )}
          </div>
        </ModalBody>
        <ModalFooter className="gap-2">
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          {form && (
            <Button loading={busy} onClick={send}>
              {t('forms.my.send')}
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
