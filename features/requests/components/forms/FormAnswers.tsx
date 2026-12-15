'use client';
/** The answers of a sent request form, as "Label: value" lines in the order of its fields. */
import { fmtDay, fmtRange } from '@/lib/listFormat';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import type { FormField, FormValues } from '@/features/requests/api/forms';

/** One answer as text (dates in the app's style, amounts with their currency). */
export function answerText(
  f: FormField,
  v: any,
  lang: string,
  t: (k: string) => string
): string {
  if (v === undefined || v === null || v === '') return '—';
  switch (f.type) {
    case 'DATE':
      return fmtDay(String(v), lang);
    case 'DATE_RANGE':
      return fmtRange(v?.from, v?.to, lang);
    case 'AMOUNT': {
      const n = Number(v);
      const cur = f.currency || 'USD';
      return cur === 'USD'
        ? `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
        : `${n.toLocaleString('en-US')} ៛`;
    }
    case 'YES_NO':
      return t(v === true ? 'forms.fill.yes' : 'forms.fill.no');
    case 'FILE':
      return decodeURIComponent(String(v).split('/').pop() || '');
    default:
      return String(v);
  }
}

export default function FormAnswers({
  fields,
  values
}: {
  fields: FormField[];
  values: FormValues;
}) {
  const { t, lang } = useI18n();
  return (
    <dl className="divide-y divide-gray-100 rounded-xl border border-gray-100 dark:divide-gray-800 dark:border-gray-800">
      {fields.map((f) => {
        const v = values?.[f.key];
        const safeLink =
          f.type === 'FILE' &&
          typeof v === 'string' &&
          /^(https?:|\/|data:|blob:)/.test(v) &&
          !v.startsWith('//');
        return (
          <div
            key={f.key}
            className="grid gap-1 px-4 py-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4"
          >
            <dt className="text-sm text-gray-500">{f.label}</dt>
            <dd className="whitespace-pre-wrap break-words text-sm text-gray-900 dark:text-gray-100">
              {safeLink ? (
                <a
                  href={v}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-600 underline underline-offset-2"
                >
                  {answerText(f, v, lang, t)}
                </a>
              ) : (
                answerText(f, v, lang, t)
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
