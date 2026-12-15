'use client';
/**
 * Overtime for payroll (HR admins, on a computer): download the salary template, upload the filled-in
 * file to check it, and export the month's approved overtime with the pay calculated. The salary file
 * is only read, never stored (backend: /admin/salary-import, HR admins only).
 */
import React, { useRef, useState } from 'react';
import { Button } from '@nextui-org/react';
import toast from 'react-hot-toast';
import { DocumentDownload, DocumentUpload, TickCircle } from 'iconsax-react';
import {
  downloadSalaryImportTemplate,
  exportOvertimeExcel,
  uploadSalaryFile
} from '@/features/salary/api/salaryImport';
import { errorMessage } from '@/features/employees/api/management';
import { usePhone } from '@/lib/device';
import { isoDay } from '@/lib/listFormat';
import { useI18n } from '@/lib/i18n/LanguageProvider';

type Validation = {
  rowNumber: number;
  internalId?: string;
  employeeId?: string;
  employeeName?: string;
  overtimeDate?: string | null;
  totalHours?: number | null;
  calTotalHours?: number | null;
  totalFee?: number | null;
};
type Result = {
  totalRecords: number;
  successfulRecords: number;
  failedRecords: number;
  validations?: Validation[];
  message?: string;
};

const EXTENSIONS = ['.xlsx', '.xls', '.csv'];
const PREVIEW_ROWS = 50;

function monthRange(month: string): [string, string] {
  const [y, m] = month.split('-').map(Number);
  return [isoDay(new Date(y, m - 1, 1)), isoDay(new Date(y, m, 0))];
}

export default function OvertimePayroll() {
  const { t } = useI18n();
  const phone = usePhone();
  const thisMonth = isoDay(new Date()).slice(0, 7);
  const [month, setMonth] = useState(thisMonth);
  const [[startDate, endDate], setRange] = useState(monthRange(thisMonth));
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<'template' | 'check' | 'export' | null>(
    null
  );
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  if (phone) {
    return (
      <p className="rounded-2xl border border-gray-100 p-8 text-center text-sm text-gray-500 dark:border-gray-800">
        {t('payroll.computerOnly')}
      </p>
    );
  }

  const pickMonth = (v: string) => {
    setMonth(v);
    if (v) setRange(monthRange(v));
    setResult(null);
  };

  const pickFile = (f: File | null) => {
    setResult(null);
    setError(null);
    if (!f) return setFile(null);
    const ext = '.' + (f.name.split('.').pop() || '').toLowerCase();
    if (!EXTENSIONS.includes(ext)) {
      setFile(null);
      if (input.current) input.current.value = '';
      setError(t('payroll.badFile'));
      return;
    }
    setFile(f);
  };

  const periodOk = !!startDate && !!endDate && startDate <= endDate;

  const template = async () => {
    setBusy('template');
    try {
      await downloadSalaryImportTemplate();
    } catch (e) {
      toast.error(t('payroll.failed', { msg: errorMessage(e) }));
    } finally {
      setBusy(null);
    }
  };

  const check = async () => {
    if (!file || !periodOk) return;
    setBusy('check');
    setError(null);
    setResult(null);
    try {
      const r = await uploadSalaryFile(file, startDate, endDate);
      setResult(r?.payload ?? null);
    } catch (e) {
      setError(t('payroll.failed', { msg: errorMessage(e) }));
    } finally {
      setBusy(null);
    }
  };

  const exportPayroll = async () => {
    if (!file || !periodOk) return;
    setBusy('export');
    setError(null);
    try {
      await exportOvertimeExcel(file, startDate, endDate);
      toast.success(t('payroll.exported'));
    } catch (e) {
      setError(t('payroll.failed', { msg: errorMessage(e) }));
    } finally {
      setBusy(null);
    }
  };

  const field =
    'h-10 rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100';
  const step =
    'rounded-2xl border border-gray-100 bg-white p-4 dark:border-gray-800 dark:bg-gray-900';
  const rows = result?.validations ?? [];

  return (
    <div className="space-y-4">
      {/* 1. template */}
      <section className={step} aria-labelledby="payroll-step1">
        <h3
          id="payroll-step1"
          className="text-sm font-semibold text-gray-900 dark:text-white"
        >
          {t('payroll.step1')}
        </h3>
        <p className="mb-3 mt-1 text-sm text-gray-500">
          {t('payroll.step1Hint')}
        </p>
        <Button
          size="sm"
          variant="bordered"
          isLoading={busy === 'template'}
          startContent={
            busy !== 'template' && (
              <DocumentDownload size={16} color="currentColor" />
            )
          }
          onPress={template}
        >
          {t('payroll.template')}
        </Button>
      </section>

      {/* 2. period and file */}
      <section className={step} aria-labelledby="payroll-step2">
        <h3
          id="payroll-step2"
          className="text-sm font-semibold text-gray-900 dark:text-white"
        >
          {t('payroll.step2')}
        </h3>
        <p className="mb-3 mt-1 text-sm text-gray-500">
          {t('payroll.step2Hint')}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm">
            <span className="mb-1 block text-gray-600 dark:text-gray-300">
              {t('payroll.month')}
            </span>
            <input
              type="month"
              value={month}
              onChange={(e) => pickMonth(e.target.value)}
              className={field}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-gray-600 dark:text-gray-300">
              {t('payroll.from')}
            </span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setRange([e.target.value, endDate]);
                setResult(null);
              }}
              className={field}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-gray-600 dark:text-gray-300">
              {t('payroll.to')}
            </span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setRange([startDate, e.target.value]);
                setResult(null);
              }}
              className={field}
            />
          </label>
          <label className="block min-w-[240px] flex-1 text-sm">
            <span className="mb-1 block text-gray-600 dark:text-gray-300">
              {t('payroll.file')}
            </span>
            <input
              ref={input}
              type="file"
              accept={EXTENSIONS.join(',')}
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm text-gray-700 file:mr-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-3 file:py-2 file:text-sm file:font-medium file:text-indigo-700 hover:file:bg-indigo-100 dark:text-gray-300"
            />
          </label>
        </div>
        {!periodOk && (
          <p className="mt-2 text-sm text-red-600">{t('payroll.badPeriod')}</p>
        )}
      </section>

      {/* 3. check and export */}
      <section className={step} aria-labelledby="payroll-step3">
        <h3
          id="payroll-step3"
          className="text-sm font-semibold text-gray-900 dark:text-white"
        >
          {t('payroll.step3')}
        </h3>
        <p className="mb-3 mt-1 text-sm text-gray-500">
          {t('payroll.step3Hint')}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="bordered"
            isDisabled={!file || !periodOk || !!busy}
            isLoading={busy === 'check'}
            startContent={
              busy !== 'check' && (
                <DocumentUpload size={16} color="currentColor" />
              )
            }
            onPress={check}
          >
            {t('payroll.check')}
          </Button>
          <Button
            size="sm"
            color="primary"
            className="bg-indigo-600"
            isDisabled={!file || !periodOk || !!busy}
            isLoading={busy === 'export'}
            startContent={
              busy !== 'export' && (
                <DocumentDownload size={16} color="currentColor" />
              )
            }
            onPress={exportPayroll}
          >
            {t('payroll.export')}
          </Button>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300"
          >
            {error}
          </p>
        )}

        {result && (
          <div className="mt-4" aria-live="polite">
            <p className="mb-3 flex items-center gap-2 text-sm text-green-700 dark:text-green-300">
              <TickCircle size={18} color="currentColor" variant="Bold" />
              {t('payroll.checked')}
            </p>
            <dl className="mb-3 grid grid-cols-3 gap-2 text-center">
              {(
                [
                  ['payroll.total', result.totalRecords, 'text-gray-900'],
                  [
                    'payroll.withOt',
                    result.successfulRecords,
                    'text-green-700'
                  ],
                  ['payroll.withoutOt', result.failedRecords, 'text-amber-700']
                ] as const
              ).map(([k, n, c]) => (
                <div
                  key={k}
                  className="rounded-xl bg-gray-50 px-3 py-2 dark:bg-gray-800/60"
                >
                  <dt className="text-xs text-gray-500">{t(k)}</dt>
                  <dd className={`text-lg font-semibold dark:text-white ${c}`}>
                    {n}
                  </dd>
                </div>
              ))}
            </dl>
            {rows.length > 0 && (
              <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-800">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="bg-gray-50 text-[11px] uppercase tracking-wide text-gray-500 dark:bg-gray-800/40">
                      <th scope="col" className="px-3 py-2">
                        {t('payroll.row')}
                      </th>
                      <th scope="col" className="px-3 py-2">
                        {t('review.employee')}
                      </th>
                      <th scope="col" className="px-3 py-2">
                        {t('my.date')}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right">
                        {t('payroll.hours')}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right">
                        {t('payroll.fee')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, PREVIEW_ROWS).map((v, i) => (
                      <tr
                        key={`${v.rowNumber}-${i}`}
                        className="border-t border-gray-50 dark:border-gray-800"
                      >
                        <td className="px-3 py-2 tabular-nums text-gray-500">
                          {v.rowNumber}
                        </td>
                        <td className="px-3 py-2">
                          {v.employeeName || v.internalId || v.employeeId}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2">
                          {v.overtimeDate || (
                            <span className="text-gray-400">
                              {t('payroll.noOt')}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {v.calTotalHours ?? v.totalHours ?? '—'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {v.totalFee != null ? v.totalFee.toFixed(2) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {rows.length > PREVIEW_ROWS && (
                  <p className="border-t border-gray-50 px-3 py-2 text-xs text-gray-500 dark:border-gray-800">
                    {t('payroll.more', { n: rows.length - PREVIEW_ROWS })}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
