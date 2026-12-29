'use client';
import { Building4 } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import { Card } from '@/components/ui/card';
import CompanyInfo from '@/features/settings/components/CompanyInfo';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/**
 * Company information on its own page, so HR can change it on a phone too (the rest of company
 * set-up, including logo and colours, is done on a computer under Settings).
 */
export default function CompanyInfoPage() {
  const { t } = useI18n();
  return (
    <PageShell width="form">
      <PageHeader
        icon={<Building4 size="24" variant="Bold" color="currentColor" />}
        title={t('companyInfo.title')}
        subtitle={t('companyInfo.pageSubtitle')}
      />
      <Card className="p-4 sm:p-5">
        <CompanyInfo />
      </Card>
    </PageShell>
  );
}
