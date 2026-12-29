'use client';
/**
 * Overtime for payroll (HR admins, on a computer): download the salary template, upload the filled-in
 * file to check it, and export the month's approved overtime with the pay calculated. The salary file
 * is only read, never stored (backend: /admin/salary-import, HR admins only).
 */
import React, { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
import { INPUT_CLASSES } from '@/components/ui/input';
import toast from 'react-hot-toast';
import {
  DocumentDownload,
  DocumentUpload,
  Monitor,
  TickCircle
} from 'iconsax-react';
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
      <EmptyState
        icon={<Monitor size={40} color="currentColor" />}
        title={t('payroll.computerOnly')}
      />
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

  const field = `${INPUT_CLASSES} w-auto min-w-[10rem]`;
  const step = 'p-4 sm:p-5';
  const label = 'mb-1 block text-sm font-medium text-secondary-fg';
  const rows = result?.validations ?? [];

  return (
    <div className="space-y-4">
      {/* 1. template */}
      <Card className={step} role="region" aria-labelledby="payroll-step1">
        <h3
          id="payroll-step1"
          className="text-base font-semibold text-foreground"
        >
          {t('payroll.step1')}
        </h3>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">
          {t('payroll.step1Hint')}
        </p>
        <Button
          variant="secondary"
          loading={busy === 'template'}
          onClick={template}
        >
          {busy !== 'template' && (
            <DocumentDownload size={18} color="currentColor" aria-hidden />
          )}
          {t('payroll.template')}
        </Button>
      </Card>

      {/* 2. period and file */}
      <Card className={step} role="region" aria-labelledby="payroll-step2">
        <h3
          id="payroll-step2"
          className="text-base font-semibold text-foreground"
        >
          {t('payroll.step2')}
        </h3>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">
          {t('payroll.step2Hint')}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block text-sm">
            <span className={label}>{t('payroll.month')}</span>
            <input
              type="month"
              value={month}
              onChange={(e) => pickMonth(e.target.value)}
              className={field}
            />
          </label>
          <label className="block text-sm">
            <span className={label}>{t('payroll.from')}</span>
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
            <span className={label}>{t('payroll.to')}</span>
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
            <span className={label}>{t('payroll.file')}</span>
            <input
              ref={input}
              type="file"
              accept={EXTENSIONS.join(',')}
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
              className="block w-full rounded-lg text-sm text-secondary-fg file:mr-3 file:h-10 file:rounded-lg file:border-0 file:bg-primary-soft file:px-4 file:text-sm file:font-medium file:text-primary-text hover:file:bg-indigo-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 dark:hover:file:bg-white/10"
            />
          </label>
        </div>
        {!periodOk && (
          <p role="alert" className="mt-2 text-sm text-danger-text">
            {t('payroll.badPeriod')}
          </p>
        )}
      </Card>

      {/* 3. check and export */}
      <Card className={step} role="region" aria-labelledby="payroll-step3">
        <h3
          id="payroll-step3"
          className="text-base font-semibold text-foreground"
        >
          {t('payroll.step3')}
        </h3>
        <p className="mb-4 mt-1 text-sm text-muted-foreground">
          {t('payroll.step3Hint')}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={!file || !periodOk || !!busy}
            loading={busy === 'check'}
            onClick={check}
          >
            {busy !== 'check' && (
              <DocumentUpload size={18} color="currentColor" aria-hidden />
            )}
            {t('payroll.check')}
          </Button>
          <Button
            disabled={!file || !periodOk || !!busy}
            loading={busy === 'export'}
            onClick={exportPayroll}
          >
            {busy !== 'export' && (
              <DocumentDownload size={18} color="currentColor" aria-hidden />
            )}
            {t('payroll.export')}
          </Button>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger-text"
          >
            {error}
          </p>
        )}

        {result && (
          <div className="mt-4" aria-live="polite">
            <p className="mb-3 flex items-center gap-2 text-sm font-medium text-success-text">
              <TickCircle size={18} color="currentColor" variant="Bold" />
              {t('payroll.checked')}
            </p>
            <dl className="mb-3 grid grid-cols-3 gap-2 text-center">
              {(
                [
                  ['payroll.total', result.totalRecords, 'text-foreground'],
                  [
                    'payroll.withOt',
                    result.successfulRecords,
                    'text-success-text'
                  ],
                  [
                    'payroll.withoutOt',
                    result.failedRecords,
                    'text-warning-text'
                  ]
                ] as const
              ).map(([k, n, c]) => (
                <div
                  key={k}
                  className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-white/5"
                >
                  <dt className="text-xs text-muted-foreground">{t(k)}</dt>
                  <dd className={`text-2xl font-bold tabular-nums ${c}`}>
                    {n}
                  </dd>
                </div>
              ))}
            </dl>
            {rows.length > 0 && (
              <div className="overflow-x-auto rounded-2xl border border-border bg-background">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 z-[1]">
                    <tr className="border-b border-border bg-gray-50 text-xs text-secondary-fg dark:bg-white/5 [&:lang(en)]:uppercase">
                      <th scope="col" className="px-4 py-3 font-medium">
                        {t('payroll.row')}
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        {t('payroll.employee')}
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        {t('payroll.date')}
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-right font-medium"
                      >
                        {t('payroll.hours')}
                      </th>
                      <th
                        scope="col"
                        className="px-4 py-3 text-right font-medium"
                      >
                        {t('payroll.fee')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.slice(0, PREVIEW_ROWS).map((v, i) => (
                      <tr
                        key={`${v.rowNumber}-${i}`}
                        className="border-b border-border last:border-0"
                      >
                        <td className="px-4 py-3 tabular-nums text-muted-foreground">
                          {v.rowNumber}
                        </td>
                        <td className="px-4 py-3 text-foreground">
                          {v.employeeName || v.internalId || v.employeeId}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-secondary-fg">
                          {v.overtimeDate || (
                            <span className="text-muted-foreground">
                              {t('payroll.noOt')}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {v.calTotalHours ?? v.totalHours ?? '—'}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {v.totalFee != null ? v.totalFee.toFixed(2) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {rows.length > PREVIEW_ROWS && (
                  <p className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
                    {t('payroll.more', { n: rows.length - PREVIEW_ROWS })}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
