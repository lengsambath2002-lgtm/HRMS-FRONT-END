'use client';
/**
 * My requests (phone tab): the employee's own leave and overtime requests in one place,
 * a Leave | Overtime | Forms switch on top of the same lists as /summary/leave and /summary/overtime.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import MyLeaveList from '@/features/leave/components/MyLeaveList';
import MyOvertimeList from '@/features/overtime/components/MyOvertimeList';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { cn } from '@/lib/utils';

import MyFormRequests from '@/features/requests/components/forms/MyFormRequests';
type Kind = 'leave' | 'overtime' | 'forms';

export default function MyRequestsHub() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const type = params.get('type');
  const kind: Kind = type === 'overtime' || type === 'forms' ? type : 'leave';

  const options: { key: Kind; label: string }[] = [
    { key: 'leave', label: t('nav.leave') },
    { key: 'overtime', label: t('nav.overtime') },
    { key: 'forms', label: t('forms.tab') }
  ];

  const switcher = (
    <div
      role="tablist"
      aria-label={t('nav.myRequests')}
      className="mb-3 grid grid-cols-3 gap-1 rounded-xl bg-gray-100 p-1 dark:bg-gray-800"
    >
      {options.map((o) => {
        const on = o.key === kind;
        return (
          <button
            key={o.key}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() =>
              router.replace(
                o.key === 'leave' ? '/requests' : `/requests?type=${o.key}`,
                { scroll: false }
              )
            }
            className={cn(
              'rounded-lg py-2 text-sm font-medium transition',
              on
                ? 'bg-white text-gray-900 shadow-sm dark:bg-gray-950 dark:text-white'
                : 'text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );

  const title = t('nav.myRequests');
  if (kind === 'forms')
    return <MyFormRequests key="forms" title={title} above={switcher} />;
  return kind === 'overtime' ? (
    <MyOvertimeList key="ot" title={title} above={switcher} />
  ) : (
    <MyLeaveList key="leave" title={title} above={switcher} />
  );
}
