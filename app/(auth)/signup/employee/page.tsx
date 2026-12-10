'use client';
import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Input,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  Select,
  SelectItem,
  useDisclosure
} from '@nextui-org/react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { TickCircle } from 'iconsax-react';
import TermsModal from '@/components/auth/TermsModal';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import {
  errorMessage,
  lookupCompanyCode,
  registerEmployee
} from '@/backend/management';

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

type CompanyInfo = {
  code: string;
  name: string;
  departments: { code: string; name: string }[];
};

/** Employee sign-up: company code -> details. HR approves and emails a temporary password. */
function EmployeeSignup() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const [companyCode, setCompanyCode] = useState(params.get('code') || '');
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [checking, setChecking] = useState(false);
  const [form, setForm] = useState({
    userId: '',
    flnm: '',
    eml: '',
    clph_NO: '',
    dvsn_CD: '',
    jbcl_NM: '',
    emp_NO: ''
  });
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const terms = useDisclosure();

  const checkCode = async (code = companyCode) => {
    if (!code.trim()) return;
    setChecking(true);
    try {
      const res = await lookupCompanyCode(code);
      setCompany(res.data.payload);
      setForm((f) => ({ ...f, dvsn_CD: '' }));
    } catch (e) {
      setCompany(null);
      toast.error(errorMessage(e, t('employeeSignup.unknownCode')));
    } finally {
      setChecking(false);
    }
  };

  // Invite links: /signup/employee?code=ACME-1234
  useEffect(() => {
    if (params.get('code')) checkCode(params.get('code') || '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setField =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const emailOk = EMAIL_PATTERN.test(form.eml.trim());
  const canSubmit =
    !!company &&
    !!form.userId.trim() &&
    !!form.flnm.trim() &&
    emailOk &&
    !!form.dvsn_CD &&
    agreed &&
    !saving;

  const submit = async () => {
    if (!canSubmit || !company) return;
    setSaving(true);
    try {
      const res = await registerEmployee({
        companyCode: company.code,
        userId: form.userId.trim(),
        flnm: form.flnm.trim(),
        eml: form.eml.trim(),
        clph_NO: form.clph_NO.trim(),
        dvsn_CD: form.dvsn_CD,
        jbcl_NM: form.jbcl_NM.trim(),
        emp_NO: form.emp_NO.trim()
      });
      toast.success(
        t('employeeSignup.requestSent', { company: company.name, email: res.data.payload.eml }),
        { duration: 6000 }
      );
      router.push('/approval');
    } catch (e) {
      toast.error(errorMessage(e, t('employeeSignup.failed')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="flex min-h-screen items-center justify-center px-4 py-8">
      <Card className="w-full max-w-md rounded-3xl shadow-sm">
        <CardHeader className="flex-col items-center px-4 pb-0 pt-6">
          <p className="text-center text-2xl font-extrabold text-gray-800 dark:text-white">
            {t('signup.employeeTitle')}
          </p>
          <p className="mt-1 text-center text-sm text-gray-500">
            {t('employeeSignup.askCode')}
          </p>
        </CardHeader>
        <CardBody className="px-8 pb-8 pt-6">
          <form
            className="flex flex-col gap-5"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <div className="flex items-start gap-2">
              <Input
                isRequired
                label={t('employeeSignup.companyCode')}
                placeholder={t('employeeSignup.codePlaceholder')}
                value={companyCode}
                onChange={(e) => {
                  setCompanyCode(e.target.value.toUpperCase());
                  setCompany(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    checkCode();
                  }
                }}
                endContent={
                  company ? (
                    <TickCircle size="20" variant="Bold" color="#16A34A" />
                  ) : null
                }
              />
              {!company && (
                <Button
                  className="h-14"
                  color="primary"
                  variant="flat"
                  isLoading={checking}
                  isDisabled={!companyCode.trim()}
                  onPress={() => checkCode()}
                >
                  {t('employeeSignup.check')}
                </Button>
              )}
            </div>

            {company && (
              <>
                <p className="-mt-2 text-sm text-gray-600">
                  {t('employeeSignup.joining')} <span className="font-semibold">{company.name}</span>
                </p>
                <Input
                  isRequired
                  label={t('employeeSignup.id')}
                  description={t('employeeSignup.idHint')}
                  value={form.userId}
                  onChange={setField('userId')}
                />
                <Input
                  isRequired
                  label={t('employeeSignup.fullName')}
                  value={form.flnm}
                  onChange={setField('flnm')}
                />
                <Input
                  isRequired
                  type="email"
                  label={t('employeeSignup.email')}
                  value={form.eml}
                  onChange={setField('eml')}
                  isInvalid={!!form.eml && !emailOk}
                  errorMessage={t('common.emailInvalid')}
                />
                <Input
                  type="tel"
                  label={t('employeeSignup.phone')}
                  value={form.clph_NO}
                  onChange={setField('clph_NO')}
                />
                <Select
                  isRequired
                  label={t('employeeSignup.department')}
                  selectedKeys={form.dvsn_CD ? [form.dvsn_CD] : []}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, dvsn_CD: e.target.value }))
                  }
                >
                  {company.departments.map((d) => (
                    <SelectItem key={d.code} value={d.code}>
                      {d.name}
                    </SelectItem>
                  ))}
                </Select>
                <Input
                  label={t('employeeSignup.position')}
                  value={form.jbcl_NM}
                  onChange={setField('jbcl_NM')}
                />
                <Input
                  label={t('employeeSignup.employeeNo')}
                  value={form.emp_NO}
                  onChange={setField('emp_NO')}
                />
                <div className="flex items-start gap-2">
                  <Checkbox isSelected={agreed} onValueChange={setAgreed} />
                  <span className="text-sm text-gray-600">
                    {t('common.agreeTo')}{' '}
                    <button
                      type="button"
                      onClick={terms.onOpen}
                      className="text-blue-500 hover:underline"
                    >
                      {t('common.terms')}
                    </button>
                  </span>
                </div>
                <Button
                  type="submit"
                  color="primary"
                  size="lg"
                  className="mt-2 rounded-lg"
                  isDisabled={!canSubmit}
                  isLoading={saving}
                >
                  {t('employeeSignup.sendRequest')}
                </Button>
              </>
            )}
            <p className="text-center text-sm text-gray-500">
              <Link href="/signup" className="text-blue-600 hover:underline">
                {t('common.back')}
              </Link>
              {' · '}
              <Link href="/signin" className="text-blue-600 hover:underline">
                {t('common.signIn')}
              </Link>
            </p>
          </form>
        </CardBody>
      </Card>
      <TermsModal isOpen={terms.isOpen} onOpenChange={terms.onOpenChange} />
    </section>
  );
}

export default function EmployeeSignupPage() {
  return (
    <Suspense>
      <EmployeeSignup />
    </Suspense>
  );
}
