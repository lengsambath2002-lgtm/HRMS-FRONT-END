'use client';
/** The answers of a sent request, as "Label: value" lines in the order of its fields. */
import toast from 'react-hot-toast';
import { fmtDay, fmtRange } from '@/lib/listFormat';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { getFile } from '@/features/leave/api/leave';
import {
  optionLabel,
  optionValue,
  type FormField,
  type FormValues
} from '@/features/requests/api/forms';

/** A time as HH:mm ("08:30", "08:30:00" or {hour, minute}). */
export function timeText(v: any): string {
  if (v && typeof v === 'object' && 'hour' in v)
    return `${String(v.hour).padStart(2, '0')}:${String(v.minute ?? 0).padStart(
      2,
      '0'
    )}`;
  return String(v).slice(0, 5);
}

/** One answer as text (dates in the app's style, amounts with their currency, choices by their label). */
export function answerText(
  f: FormField,
  v: any,
  lang: string,
  t: (k: string) => string
): string {
  if (v === undefined || v === null || v === '') return '—';
  switch (f.type) {
    case 'DATE':
      return fmtDay(String(v).slice(0, 10), lang);
    case 'DATE_RANGE':
      return fmtRange(v?.from, v?.to, lang);
    case 'TIME':
      return timeText(v);
    case 'AMOUNT': {
      const n = Number(v);
      const cur = f.currency || 'USD';
      return cur === 'USD'
        ? `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
        : `${n.toLocaleString('en-US')} ៛`;
    }
    case 'SELECT': {
      const hit = (f.options ?? []).find((o) => optionValue(o) === String(v));
      return hit ? optionLabel(hit) : String(v);
    }
    case 'YES_NO':
      return t(v === true ? 'forms.fill.yes' : 'forms.fill.no');
    case 'FILE':
      return decodeURIComponent(String(v).split('/').pop() || '');
    default:
      return String(v);
  }
}

/** A stored file name (leave attachments): fetched with the session, then saved. */
async function downloadStored(name: string, failed: string) {
  try {
    const res = await getFile(name);
    const url = window.URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  } catch {
    toast.error(failed);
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
    <dl className="divide-y divide-border rounded-2xl border border-border">
      {fields.map((f) => {
        const v = values?.[f.key];
        const isFile = f.type === 'FILE' && typeof v === 'string' && !!v;
        const safeLink =
          isFile && /^(https?:|\/|data:|blob:)/.test(v) && !v.startsWith('//');
        return (
          <div
            key={f.key}
            className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(7rem,11rem)_minmax(0,1fr)] sm:gap-4"
          >
            <dt className="text-sm text-muted-foreground">{f.label}</dt>
            <dd className="whitespace-pre-wrap break-words text-sm text-foreground">
              {safeLink ? (
                <a
                  href={v}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded py-1 text-left text-primary-text underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {answerText(f, v, lang, t)}
                </a>
              ) : isFile ? (
                <button
                  type="button"
                  onClick={() => downloadStored(v, t('req.fileFailed'))}
                  className="rounded py-1 text-left text-primary-text underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {answerText(f, v, lang, t)}
                </button>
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
