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
    <article className="mx-auto w-full max-w-3xl rounded-2xl border border-border bg-background px-5 py-8 sm:px-12 print:border-0">
      <header className="border-b border-border pb-6">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase text-primary-text">
          {policy.category || t('pol.policy')}
          {policy.status === 'DRAFT' && (
            <span className="rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-medium text-warning-text">
              {t('pol.draft')}
            </span>
          )}
        </div>
        <h1 className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
          {policy.title || t('pol.untitled')}
        </h1>
        {policy.summary && (
          <p className="mt-3 text-base leading-7 text-secondary-fg">
            {policy.summary}
          </p>
        )}
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-2 text-sm">
          {policy.effectiveDate && (
            <div>
              <dt className="text-xs text-muted-foreground">
                {t('pol.effective')}
              </dt>
              <dd className="font-medium text-foreground">
                {day(policy.effectiveDate)}
              </dd>
            </div>
          )}
          {policy.version > 0 && (
            <div>
              <dt className="text-xs text-muted-foreground">
                {t('pol.version')}
              </dt>
              <dd className="font-medium text-foreground">{policy.version}</dd>
            </div>
          )}
          {policy.updatedAt && (
            <div>
              <dt className="text-xs text-muted-foreground">
                {t('pol.updated')}
              </dt>
              <dd className="font-medium text-foreground">
                {day(policy.updatedAt)}
                {policy.updatedBy ? ` · ${policy.updatedBy}` : ''}
              </dd>
            </div>
          )}
        </dl>
      </header>
      {showContents && toc.length >= 3 && (
        <nav className="mt-6 rounded-2xl bg-gray-50 px-5 py-4 dark:bg-white/5 print:hidden">
          <p className="text-xs font-semibold uppercase text-muted-foreground">
            {t('pol.contents')}
          </p>
          <ol className="mt-2 space-y-1 text-sm">
            {toc.map((h) => (
              <li key={h.id} className={h.level === 2 ? 'pl-4' : ''}>
                <a
                  href={`#${h.id}`}
                  className="inline-block rounded py-1 text-secondary-fg hover:text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
          <p className="py-10 text-center text-sm text-muted-foreground">
            {t('pol.empty')}
          </p>
        )}
      </div>
    </article>
  );
}
