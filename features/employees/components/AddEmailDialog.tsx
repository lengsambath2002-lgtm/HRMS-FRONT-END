'use client';
/**
 * The quick step of the login roll-out: add a person's email and (ticked by default) create their
 * login in one go. Saves the email (PUT /admin/employees/{id}) and then POST .../login, which emails a
 * temporary password (notifyTemporaryPassword tells HR; the password itself is never logged).
 */
import React, { useEffect, useState } from 'react';
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { REQUEST_MODAL_CLASSES } from '@/features/requests/components/modalLook';
import { notifyTemporaryPassword } from '@/lib/api/ihttp';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import {
  Employee,
  createEmployeeLogin,
  errorMessage,
  updateEmployee
} from '@/features/employees/api/management';
import { EMAIL_RE } from './employeeParts';

export default function AddEmailDialog({
  person,
  onClose,
  onSaved
}: {
  person: Employee | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [login, setLogin] = useState(true);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!person) return;
    setEmail(person.email || '');
    setLogin(true);
    setTouched(false);
    setBusy(false);
  }, [person]);

  const value = email.trim();
  const ok = EMAIL_RE.test(value);
  const error = touched && !ok ? t('empm.form.emailInvalid') : null;

  const save = async () => {
    setTouched(true);
    if (!person || !ok) return;
    setBusy(true);
    try {
      if (value !== (person.email || '').trim())
        await updateEmployee(person.id, { email: value });
      if (login) {
        const res = await createEmployeeLogin(person.id);
        notifyTemporaryPassword(res.data.payload, person.fullName);
      } else {
        toast.success(t('empm.addEmail.saved', { name: person.fullName }));
      }
      onClose();
      onSaved();
    } catch (e) {
      toast.error(errorMessage(e, t('emp.saveFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={!!person}
      onOpenChange={(o) => !o && onClose()}
      size="md"
      placement="auto"
      classNames={REQUEST_MODAL_CLASSES}
    >
      <ModalContent>
        {(close) => (
          <>
            <ModalHeader className="flex flex-col gap-0.5 pr-12">
              <span className="text-lg font-semibold">
                {t('empm.addEmail.title')}
              </span>
              {person && (
                <span className="break-words text-sm font-normal text-muted-foreground">
                  {t('empm.addEmail.for', {
                    name: person.fullName,
                    id: person.userId
                  })}
                </span>
              )}
            </ModalHeader>
            <ModalBody>
              <form
                id="add-email-form"
                noValidate
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  save();
                }}
              >
                <FormField label={t('emp.email')} required error={error}>
                  <Input
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                  />
                </FormField>
                <label
                  className={
                    'flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border p-3 ' +
                    (login
                      ? 'border-primary/40 bg-primary-soft'
                      : 'border-border')
                  }
                >
                  <Checkbox
                    checked={login}
                    onCheckedChange={(v) => setLogin(v === true)}
                    className="mt-0.5"
                  />
                  <span className="text-sm text-foreground">
                    {t('empm.addEmail.createLogin')}
                  </span>
                </label>
              </form>
            </ModalBody>
            <ModalFooter className="flex-col-reverse gap-2 sm:flex-row">
              <Button variant="secondary" onClick={close}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" form="add-email-form" loading={busy}>
                {login
                  ? t('empm.addEmail.saveAndLogin')
                  : t('empm.addEmail.save')}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
