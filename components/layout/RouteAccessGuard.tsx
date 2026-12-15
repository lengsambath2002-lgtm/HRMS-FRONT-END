'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Monitor, ShieldAlert, Smartphone } from 'lucide-react';
import { isDesktopOnlyPath, isPhoneOnlyPath, usePhone } from '@/lib/device';
import { useSidebar } from '@/hooks/useSidebar';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { RouteSkeleton } from '@/components/ui/skeletons';

/**
 * The menu a management page belongs to. A user may open the page only if that menu is in their
 * sidebar; the API refuses them anyway, so without this they would get a page full of errors.
 * Null: open to everyone signed in.
 */
export function requiredMenus(pathname: string): string[] | null {
  if (pathname.startsWith('/platform')) return ['companies'];
  if (!pathname.startsWith('/admin/')) return null;
  const section = pathname.split('/')[2];
  switch (section) {
    case 'leavems':
      return ['leavems'];
    case 'otms':
      return ['otms'];
    case 'requests': // request forms: whoever approves leave or overtime
      return ['leavems', 'otms'];
    case 'attms':
      return ['attms'];
    case 'profile-changes':
      return ['profilechanges'];
    case 'employees':
    case 'signups': // sign-up requests: a tab of the Approvals page
    case 'ums': // /admin/ums/[id]: an account opened from Employee Management → Accounts
      return ['employees'];
    case 'snp':
    case 'company': // company information: Settings → Company, also on phones
      return ['snp'];
    default:
      // e.g. the organization chart, which everyone may open
      return null;
  }
}

/** Shows the page only to users whose menu includes it; otherwise a short "no access" message. */
export default function RouteAccessGuard({
  children
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() || '/';
  const allowed = useSidebar((s) => s.allowedLabels);
  const { t } = useI18n();
  const needs = requiredMenus(pathname);
  const phone = usePhone();

  // Set-up screens are done on a computer; checking in is done on the phone.
  if (phone === true && isDesktopOnlyPath(pathname))
    return <DeviceNote kind="computer" companyInfo={!!allowed?.has('snp')} />;
  if (phone === false && isPhoneOnlyPath(pathname))
    return <DeviceNote kind="phone" />;

  if (!needs) return <>{children}</>;
  if (!allowed) {
    // Roles are still loading: wait rather than start requests that may be refused.
    return <RouteSkeleton />;
  }
  if (needs.some((m) => allowed.has(m))) return <>{children}</>;

  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
      <ShieldAlert className="h-10 w-10 text-gray-400" />
      <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        {t('access.deniedTitle')}
      </h1>
      <p className="max-w-md text-sm text-gray-500">{t('access.deniedBody')}</p>
      <Link
        href="/"
        className="mt-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
      >
        {t('access.backToSummary')}
      </Link>
    </div>
  );
}

/** "Do this on a computer / on your phone" instead of a screen that does not fit the device. */
function DeviceNote({
  kind,
  companyInfo
}: {
  kind: 'computer' | 'phone';
  /** HR: company information can still be changed on a phone */
  companyInfo?: boolean;
}) {
  const { t } = useI18n();
  const Icon = kind === 'computer' ? Monitor : Smartphone;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
      <Icon className="h-10 w-10 text-indigo-400" />
      <h1 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
        {t(kind === 'computer' ? 'device.computerTitle' : 'device.phoneTitle')}
      </h1>
      <p className="max-w-md text-sm text-gray-500">
        {t(kind === 'computer' ? 'device.computerBody' : 'device.phoneBody')}
      </p>
      {companyInfo && (
        <Link
          href="/admin/company"
          className="mt-2 rounded-lg border border-indigo-200 px-4 py-2 text-sm font-medium text-indigo-600 hover:bg-indigo-50"
        >
          {t('companyInfo.editOnPhone')}
        </Link>
      )}
      <Link
        href="/"
        className="mt-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
      >
        {t('access.backToSummary')}
      </Link>
    </div>
  );
}
