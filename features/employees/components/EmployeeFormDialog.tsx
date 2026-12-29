'use client';
/**
 * Add / edit employee (NextUI modal, a bottom sheet on phones): Person, Work (unit from the org tree,
 * position, role), Approvers (1st and 2nd) and Sign-in. "Create a login now" needs an email; without
 * it the person is added with createLogin:false and HR creates the login later.
 */
import React, { useEffect, useMemo, useState } from 'react';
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
import { NativeSelect } from '@/components/ui/select';
import { REQUEST_MODAL_CLASSES } from '@/features/requests/components/modalLook';
import { notifyTemporaryPassword } from '@/lib/api/ihttp';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import {
  CompanyRole,
  Employee,
  createEmployee,
  createEmployeeLogin,
  errorMessage,
  updateEmployee
} from '@/features/employees/api/management';
import {
  assignManagers,
  getUserWithManager,
  updateAssignManagers
} from '@/features/employees/api/userManage';
import { listAllUsers } from '@/features/employees/api/listsAllUsers';
import {
  EMAIL_RE,
  UnitNode,
  approversFrom,
  signInOf,
  unitOptions
} from './employeeParts';

type Form = {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  employeeNo: string;
  position: string;
  departmentId: string;
  roleId: string;
  gender: string;
  dateOfBirth: string;
  hiredDate: string;
};

const EMPTY: Form = {
  userId: '',
  fullName: '',
  email: '',
  phone: '',
  employeeNo: '',
  position: '',
  departmentId: '',
  roleId: '',
  gender: '',
  dateOfBirth: '',
  hiredDate: ''
};

type Candidate = { loginId: string; name: string; position?: string };

function Section({
  title,
  hint,
  children
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="space-y-3 border-t border-border pt-4 first:border-0 first:pt-0">
      <legend className="float-left mb-3 w-full">
        <span className="block text-sm font-semibold text-foreground">
          {title}
        </span>
        {hint && (
          <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
            {hint}
          </span>
        )}
      </legend>
      <div className="clear-both grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
        {children}
      </div>
    </fieldset>
  );
}

export default function EmployeeFormDialog({
  open,
  onOpenChange,
  editing,
  units,
  roles,
  positions,
  defaultUnitId,
  onSaved
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** null: add a new employee */
  editing: Employee | null;
  units: UnitNode[];
  roles: CompanyRole[];
  /** positions already in use (suggestions) */
  positions: string[];
  /** the unit chosen in the list filter, preselected for a new person */
  defaultUnitId?: string;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<Form>(EMPTY);
  const [wantLogin, setWantLogin] = useState(true);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState(false);
  // approvers: chosen login ids per level, what they were, and who can be one
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [initial, setInitial] = useState<[string, string]>(['', '']);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);

  // fill the form each time it opens
  useEffect(() => {
    if (!open) return;
    setTouched(false);
    setSaving(false);
    const e = editing;
    if (e) {
      setForm({
        userId: e.userId || '',
        fullName: e.fullName || '',
        email: e.email || '',
        phone: e.phone || '',
        employeeNo: e.employeeNo || '',
        position: e.position || '',
        departmentId: e.departmentId ? String(e.departmentId) : '',
        roleId: e.roleId ? String(e.roleId) : '',
        gender: e.gender || '',
        dateOfBirth: e.dateOfBirth || '',
        hiredDate: e.hiredDate || ''
      });
      setWantLogin(false);
    } else {
      const employeeRole = roles.find((r) => r.system && r.baseRole === 'USER');
      setForm({
        ...EMPTY,
        departmentId: defaultUnitId || (units[0] ? String(units[0].id) : ''),
        roleId: employeeRole ? String(employeeRole.id) : ''
      });
      setWantLogin(true);
    }
    setFirst('');
    setSecond('');
    setInitial(['', '']);
    // the current approvers of this person (only the enabled ones, in level order)
    if (e?.userId) {
      getUserWithManager([e.userId])
        .then((r: any) => {
          const list = approversFrom(r?.data?.payload?.[0]?.managers);
          const a = list[0]?.loginId || '';
          const b = list[1]?.loginId || '';
          setFirst(a);
          setSecond(b);
          setInitial([a, b]);
        })
        .catch(() => {});
    }
    // who can approve: the backend accepts managers (MANAGER_ADMIN) only
    if (candidates === null)
      listAllUsers('MANAGER_ADMIN')
        .then((r: any) =>
          setCandidates(
            (r?.data?.payload ?? [])
              .filter((u: any) => u?.loginId)
              .map((u: any) => ({
                loginId: String(u.loginId),
                name: String(u.fullName || u.name || u.loginId),
                position: u.position || undefined
              }))
              .sort((a: Candidate, b: Candidate) =>
                a.name.localeCompare(b.name)
              )
          )
        )
        .catch(() => setCandidates([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing]);

  const set =
    (k: keyof Form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  const email = form.email.trim();
  const emailOk = !email || EMAIL_RE.test(email);
  const state = editing ? signInOf(editing) : null;
  // a person without a login can get one from here too, once there is an email
  const canOfferLogin = !editing || state === 'noEmail' || state === 'noLogin';
  const withLogin = canOfferLogin && wantLogin && !!email && emailOk;
  const sameApprover = !!first && first === second;

  const errors = {
    fullName: !form.fullName.trim() ? t('empm.form.required') : null,
    userId: !editing && !form.userId.trim() ? t('empm.form.required') : null,
    departmentId: !form.departmentId ? t('empm.form.required') : null,
    roleId: !form.roleId ? t('empm.form.required') : null,
    email: !emailOk
      ? t('empm.form.emailInvalid')
      : // an edit must not clear an email the person already had
      editing && editing.email?.trim() && !email
      ? t('empm.form.emailRequired')
      : null
  };
  const valid = !Object.values(errors).some(Boolean) && !sameApprover;
  const show = (k: keyof typeof errors) => (touched ? errors[k] : null);

  // candidates plus the current approvers (so a value that is not in the list still shows)
  const approverOptions = useMemo(() => {
    const list = [...(candidates ?? [])];
    [first, second].forEach((id) => {
      if (id && !list.some((c) => c.loginId === id))
        list.push({ loginId: id, name: id });
    });
    return list.filter((c) => c.loginId !== editing?.userId);
  }, [candidates, first, second, editing]);

  const save = async () => {
    setTouched(true);
    if (!valid) return;
    setSaving(true);
    const body: Record<string, any> = {
      fullName: form.fullName,
      phone: form.phone,
      employeeNo: form.employeeNo,
      position: form.position,
      departmentId: form.departmentId,
      roleId: form.roleId,
      gender: form.gender,
      dateOfBirth: form.dateOfBirth,
      hiredDate: form.hiredDate
    };
    // the server requires a valid email whenever the key is sent: leave it out while there is none
    if (email) body.email = email;
    let loginId = editing?.userId || form.userId.trim();
    let id = editing?.id;
    try {
      if (editing) {
        await updateEmployee(editing.id, body);
        toast.success(t('emp.updated'));
      } else {
        const res = await createEmployee({
          ...body,
          userId: form.userId.trim(),
          createLogin: withLogin
        });
        const p = res.data.payload || {};
        id = p.id ?? id;
        loginId = p.userId || loginId;
        if (p.login) notifyTemporaryPassword(p.login, form.fullName);
        else toast.success(t('empm.form.added', { name: form.fullName }));
      }
    } catch (e) {
      toast.error(errorMessage(e, t('emp.saveFailed')));
      setSaving(false);
      return;
    }
    // approvers, only when they changed (an empty list removes them)
    const chosen = [first, second].filter(Boolean);
    const changed = first !== initial[0] || second !== initial[1];
    if (changed && loginId && (editing || chosen.length)) {
      const payload = chosen.map((m, i) => ({
        managerLoginId: m,
        level: i + 1
      }));
      try {
        if (editing) await updateAssignManagers([loginId], payload);
        else await assignManagers([loginId], payload);
      } catch (e) {
        toast.error(t('empm.form.approversFailed', { msg: errorMessage(e) }));
      }
    }
    // edit: the login for a person who had none, now that there is an email
    if (editing && withLogin && id != null) {
      try {
        const res = await createEmployeeLogin(id);
        notifyTemporaryPassword(res.data.payload, form.fullName);
      } catch (e) {
        toast.error(errorMessage(e));
      }
    }
    setSaving(false);
    onOpenChange(false);
    onSaved();
  };

  const loginOptional = !editing || canOfferLogin;

  return (
    <Modal
      isOpen={open}
      onOpenChange={onOpenChange}
      size="2xl"
      placement="auto"
      scrollBehavior="inside"
      classNames={REQUEST_MODAL_CLASSES}
    >
      <ModalContent>
        {(onClose) => (
          <>
            <ModalHeader className="pr-12">
              <span className="min-w-0 break-words text-lg font-semibold">
                {editing
                  ? t('emp.editTitle', { name: editing.fullName })
                  : t('emp.addEmployee')}
              </span>
            </ModalHeader>
            <ModalBody>
              <form
                id="employee-form"
                noValidate
                className="space-y-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  save();
                }}
              >
                <Section title={t('empm.form.person')}>
                  <FormField
                    label={t('emp.fullName')}
                    required
                    error={show('fullName')}
                  >
                    <Input
                      value={form.fullName}
                      onChange={set('fullName')}
                      autoComplete="off"
                      autoFocus={!editing}
                    />
                  </FormField>
                  <FormField
                    label={t('emp.loginId')}
                    required={!editing}
                    help={editing ? undefined : t('emp.loginIdHint')}
                    error={show('userId')}
                  >
                    <Input
                      value={form.userId}
                      onChange={set('userId')}
                      disabled={!!editing}
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                    />
                  </FormField>
                  <FormField label={t('emp.employeeNo')}>
                    <Input
                      value={form.employeeNo}
                      onChange={set('employeeNo')}
                    />
                  </FormField>
                  <FormField label={t('emp.phone')}>
                    <Input
                      type="tel"
                      inputMode="tel"
                      placeholder="+855 12 345 678"
                      value={form.phone}
                      // digits and phone punctuation only
                      onChange={(e) =>
                        setForm((f) => ({
                          ...f,
                          phone: e.target.value.replace(/[^\d+\-\s()]/g, '')
                        }))
                      }
                    />
                  </FormField>
                  <FormField label={t('emp.gender')}>
                    <NativeSelect value={form.gender} onChange={set('gender')}>
                      <option value="">—</option>
                      <option value="Male">{t('emp.male')}</option>
                      <option value="Female">{t('emp.female')}</option>
                      <option value="Other">{t('emp.other')}</option>
                    </NativeSelect>
                  </FormField>
                  <FormField label={t('emp.dateOfBirth')}>
                    <Input
                      type="date"
                      value={form.dateOfBirth}
                      onChange={set('dateOfBirth')}
                    />
                  </FormField>
                </Section>

                <Section title={t('empm.form.signIn')}>
                  <FormField
                    label={t('emp.email')}
                    required={withLogin || !!(editing && editing.email)}
                    help={
                      withLogin
                        ? t('empm.form.emailRequired')
                        : loginOptional
                        ? t('empm.form.emailOptional')
                        : undefined
                    }
                    error={show('email')}
                    className="sm:col-span-2"
                  >
                    <Input
                      type="email"
                      inputMode="email"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={form.email}
                      onChange={set('email')}
                      placeholder="name@company.com"
                    />
                  </FormField>
                  {canOfferLogin && (
                    <div
                      className={
                        'rounded-xl border p-3 sm:col-span-2 ' +
                        (withLogin
                          ? 'border-primary/40 bg-primary-soft'
                          : 'border-border')
                      }
                    >
                      <label className="flex min-h-6 cursor-pointer items-start gap-3">
                        <Checkbox
                          checked={withLogin}
                          disabled={!email || !emailOk}
                          onCheckedChange={(v) => setWantLogin(v === true)}
                          className="mt-0.5"
                          aria-describedby="employee-login-hint"
                        />
                        <span className="text-sm font-medium text-foreground">
                          {t('empm.form.createLogin')}
                        </span>
                      </label>
                      {/* outside the label, so the checkbox's name stays short */}
                      <p
                        id="employee-login-hint"
                        className="mt-1 pl-8 text-xs text-muted-foreground"
                      >
                        {!email || !emailOk
                          ? t('empm.form.needsEmail')
                          : withLogin
                          ? t('empm.form.createLoginHint')
                          : t('empm.form.later')}
                      </p>
                    </div>
                  )}
                </Section>

                <Section title={t('empm.form.work')}>
                  <FormField
                    label={t('empm.unit')}
                    required
                    error={show('departmentId')}
                  >
                    <NativeSelect
                      value={form.departmentId}
                      onChange={set('departmentId')}
                    >
                      <option value="" disabled>
                        {t('empm.form.chooseUnit')}
                      </option>
                      {unitOptions(units)}
                    </NativeSelect>
                  </FormField>
                  <FormField label={t('emp.position')}>
                    <Input
                      value={form.position}
                      onChange={set('position')}
                      list="employee-positions"
                      autoComplete="off"
                    />
                  </FormField>
                  <datalist id="employee-positions">
                    {positions.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                  <FormField
                    label={t('emp.role')}
                    required
                    error={show('roleId')}
                  >
                    <NativeSelect value={form.roleId} onChange={set('roleId')}>
                      <option value="" disabled>
                        {t('empm.form.chooseRole')}
                      </option>
                      {roles.map((r) => (
                        <option key={r.id} value={String(r.id)}>
                          {r.name}
                        </option>
                      ))}
                    </NativeSelect>
                  </FormField>
                  <FormField label={t('emp.hiredDate')}>
                    <Input
                      type="date"
                      value={form.hiredDate}
                      onChange={set('hiredDate')}
                    />
                  </FormField>
                </Section>

                <Section
                  title={t('empm.form.approvers')}
                  hint={t('empm.form.approversHint')}
                >
                  {[
                    [t('empm.detail.first'), first, setFirst],
                    [t('empm.detail.second'), second, setSecond]
                  ].map(([label, value, setValue], i) => (
                    <FormField
                      key={i}
                      label={label as string}
                      error={
                        i === 1 && sameApprover
                          ? t('empm.form.approversSame')
                          : null
                      }
                    >
                      <NativeSelect
                        value={value as string}
                        disabled={candidates === null || (i === 1 && !first)}
                        onChange={(e) => {
                          (setValue as (v: string) => void)(e.target.value);
                          if (i === 0 && !e.target.value) setSecond('');
                        }}
                      >
                        <option value="">
                          {candidates === null
                            ? t('empm.form.approversLoading')
                            : t('empm.form.noApprover')}
                        </option>
                        {approverOptions.map((c) => (
                          <option key={c.loginId} value={c.loginId}>
                            {c.position ? `${c.name} · ${c.position}` : c.name}
                          </option>
                        ))}
                      </NativeSelect>
                    </FormField>
                  ))}
                </Section>
              </form>
            </ModalBody>
            <ModalFooter className="flex-col-reverse gap-2 sm:flex-row">
              <Button variant="secondary" onClick={onClose}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" form="employee-form" loading={saving}>
                {editing
                  ? t('common.save')
                  : withLogin
                  ? t('empm.form.addAndLogin')
                  : t('empm.form.add')}
              </Button>
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
