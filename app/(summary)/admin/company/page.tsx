'use client';
import { Building4 } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import CompanyInfo from '@/features/settings/components/CompanyInfo';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/**
 * Company information on its own page, so HR can change it on a phone too (the rest of company
 * set-up, including logo and colours, is done on a computer under Settings).
 */
export default function CompanyInfoPage() {
  const { t } = useI18n();
  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-5">
      <PageHeader
        icon={<Building4 size="24" variant="Bold" color="#596AF4" />}
        title={t('companyInfo.title')}
        subtitle={t('companyInfo.pageSubtitle')}
      />
      <div className="mx-auto max-w-3xl">
        <CompanyInfo />
      </div>
    </div>
  );
}
