'use client';
/**
 * My requests (phone tab): the employee's own leave and overtime requests in one place,
 * a Leave | Overtime | Forms switch on top of the same lists as /summary/leave and /summary/overtime.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import MyLeaveList from '@/features/leave/components/MyLeaveList';
import MyOvertimeList from '@/features/overtime/components/MyOvertimeList';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { RequestTabs } from '@/components/lists/RequestFilters';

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
    <RequestTabs
      label={t('nav.myRequests')}
      options={options}
      value={kind}
      onChange={(k) =>
        router.replace(k === 'leave' ? '/requests' : `/requests?type=${k}`, {
          scroll: false
        })
      }
    />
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
