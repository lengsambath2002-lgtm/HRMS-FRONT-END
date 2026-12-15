'use client';
/**
 * Send a request with one of the company's forms: pick the form (cards), fill it in, send.
 * `formId` opens a form straight away (e.g. a link from Attendance to the correction form).
 */
import { useEffect, useState } from 'react';
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import { ArrowLeft } from 'iconsax-react';
import toast from 'react-hot-toast';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { errorMessage } from '@/features/employees/api/management';
import {
  FormRequest,
  FormValues,
  getActiveForms,
  RequestForm,
  sendRequest
} from '@/features/requests/api/forms';
import FormFiller, { checkValues } from './FormFiller';
import { FormIcon } from './formLook';

export default function NewFormRequest({
  open,
  onClose,
  onSent,
  formId,
  prefill
}: {
  open: boolean;
  onClose: () => void;
  onSent: (r: FormRequest) => void;
  formId?: number | null;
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

  useEffect(() => {
    if (!open) return;
    setForm(null);
    setValues(prefill ?? {});
    setErrors({});
    setTried(false);
    getActiveForms()
      .then((r) => {
        const list = r.data.payload ?? [];
        setForms(list);
        const pick = formId
          ? list.find((f) => f.id === formId)
          : list.length === 1
          ? list[0]
          : null;
        if (pick) setForm(pick);
      })
      .catch(() => setForms([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, formId]);

  const send = async () => {
    if (!form) return;
    const e = checkValues(form.fields, values, t);
    setErrors(e);
    setTried(true);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const r = await sendRequest(form.id, values);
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
      placement="center"
      size={form ? 'xl' : '2xl'}
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex items-center gap-3">
          {form ? (
            <>
              {(forms?.length ?? 0) > 1 && !formId && (
                <button
                  type="button"
                  aria-label={t('forms.my.otherForm')}
                  onClick={() => {
                    setForm(null);
                    setErrors({});
                    setTried(false);
                  }}
                  className="rounded-lg p-1 text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <ArrowLeft size={20} color="currentColor" />
                </button>
              )}
              <FormIcon icon={form.icon} color={form.color} size={36} />
              <span className="truncate">{form.name}</span>
            </>
          ) : (
            t('forms.my.newTitle')
          )}
        </ModalHeader>
        <ModalBody>
          {!form ? (
            forms === null ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-20 animate-pulse rounded-2xl bg-gray-100 dark:bg-gray-800"
                  />
                ))}
              </div>
            ) : forms.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">
                {t('forms.my.noForms')}
              </p>
            ) : (
              <div className="grid gap-3 pb-2 sm:grid-cols-2">
                {forms.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setForm(f);
                      setValues(prefill ?? {});
                    }}
                    className="flex items-start gap-3 rounded-2xl border border-gray-200 p-4 text-left transition hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-gray-700 dark:hover:bg-gray-800"
                  >
                    <FormIcon icon={f.icon} color={f.color} />
                    <span className="min-w-0">
                      <span className="block font-medium text-gray-900 dark:text-white">
                        {f.name}
                      </span>
                      {f.description && (
                        <span className="mt-0.5 line-clamp-2 block text-sm text-gray-500">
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
                <p className="-mt-1 mb-2 text-sm text-gray-500">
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
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('common.cancel')}
          </Button>
          {form && (
            <Button
              color="primary"
              className="bg-indigo-600"
              isLoading={busy}
              onPress={send}
            >
              {t('forms.my.send')}
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
