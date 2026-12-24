'use client';
import React from 'react';
import PolicyMarkdown, {
  headingsOf
} from '@/features/policies/components/PolicyMarkdown';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** A company policy document; content is Markdown. */
export type Policy = {
  id: number;
  title: string;
  category: string | null;
  summary: string | null;
  content: string;
  status: 'DRAFT' | 'PUBLISHED';
  effectiveDate: string | null;
  version: number;
  publishedAt: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
};

const day = (d?: string | null) =>
  d
    ? new Date(d.length <= 10 ? d + 'T00:00:00' : d).toLocaleDateString(
        undefined,
        { day: 'numeric', month: 'long', year: 'numeric' }
      )
    : '';

/** A policy laid out as a document page: title block, summary, contents and body. */
export default function PolicyDocument({
  policy,
  showContents = true
}: {
  policy: Pick<
    Policy,
    | 'title'
    | 'category'
    | 'summary'
    | 'content'
    | 'effectiveDate'
    | 'version'
    | 'updatedAt'
    | 'updatedBy'
    | 'status'
  >;
  showContents?: boolean;
}) {
  const { t } = useI18n();
  const toc = headingsOf(policy.content).filter((h) => h.level <= 2);
  return (
    <article className="mx-auto w-full max-w-3xl rounded-2xl bg-white px-8 py-10 shadow-sm ring-1 ring-gray-100 dark:bg-gray-900 dark:ring-gray-800 sm:px-12 print:shadow-none print:ring-0">
      <header className="border-b border-gray-100 pb-6 dark:border-gray-800">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600">
          {policy.category || t('pol.policy')}
          {policy.status === 'DRAFT' && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] text-amber-800">
              {t('pol.draft')}
            </span>
          )}
        </div>
        <h1 className="mt-2 text-3xl font-bold leading-tight text-gray-900 dark:text-white">
          {policy.title || t('pol.untitled')}
        </h1>
        {policy.summary && (
          <p className="mt-3 text-base leading-7 text-gray-600 dark:text-gray-300">
            {policy.summary}
          </p>
        )}
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          {policy.effectiveDate && (
            <div>
              <dt className="text-xs text-gray-400">{t('pol.effective')}</dt>
              <dd className="font-medium text-gray-800 dark:text-gray-100">
                {day(policy.effectiveDate)}
              </dd>
            </div>
          )}
          {policy.version > 0 && (
            <div>
              <dt className="text-xs text-gray-400">{t('pol.version')}</dt>
              <dd className="font-medium text-gray-800 dark:text-gray-100">
                {policy.version}
              </dd>
            </div>
          )}
          {policy.updatedAt && (
            <div>
              <dt className="text-xs text-gray-400">{t('pol.updated')}</dt>
              <dd className="font-medium text-gray-800 dark:text-gray-100">
                {day(policy.updatedAt)}
                {policy.updatedBy ? ` · ${policy.updatedBy}` : ''}
              </dd>
            </div>
          )}
        </dl>
      </header>
      {showContents && toc.length >= 3 && (
        <nav className="mt-6 rounded-xl bg-gray-50 px-5 py-4 dark:bg-gray-800/60 print:hidden">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
            {t('pol.contents')}
          </p>
          <ol className="mt-2 space-y-1 text-sm">
            {toc.map((h) => (
              <li key={h.id} className={h.level === 2 ? 'pl-4' : ''}>
                <a
                  href={`#${h.id}`}
                  className="text-gray-700 hover:text-indigo-600 dark:text-gray-200"
                >
                  {h.text}
                </a>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="mt-4">
        {policy.content?.trim() ? (
          <PolicyMarkdown source={policy.content} />
        ) : (
          <p className="py-10 text-center text-sm text-gray-400">
            {t('pol.empty')}
          </p>
        )}
      </div>
    </article>
  );
}
