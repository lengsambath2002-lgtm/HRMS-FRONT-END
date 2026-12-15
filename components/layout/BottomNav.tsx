'use client';
/**
 * Phone tab bar: Summary, Attendance, Scan (hold to check in / out, see ScanButton), My requests
 * (leave and overtime, see /requests), and Approval (requests to review, see /approvals) for
 * approvers; everyone else gets My profile there. Scan always sits in the middle.
 * Shown on phones only (see lib/device.ts); computers keep the sidebar.
 */
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  DocumentText,
  Element3,
  TaskSquare,
  CalendarTick,
  User
} from 'iconsax-react';
import ScanButton from '@/components/layout/ScanButton';
import { useSidebar } from '@/hooks/useSidebar';
import { useApprovalCounts } from '@/features/requests/hooks/useApprovalCounts';
import {
  APPROVAL_KINDS,
  APPROVAL_PATHS,
  firstApprovalPath
} from '@/features/requests/approvalKinds';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { cn } from '@/lib/utils';

type Tab = {
  href: string;
  label: string;
  icon: typeof Element3;
  /** Extra path prefixes that count as this tab. */
  match?: string[];
  /** Red count on the icon. */
  badge?: number;
};

/** Pages that belong to the Approvals tab (every kind of request to decide). */
const APPROVAL_TAB_PATHS = [...APPROVAL_PATHS, '/admin/overtime', '/approvals'];

function isActive(pathname: string, tab: Tab): boolean {
  const roots = [tab.href, ...(tab.match ?? [])];
  return roots.some((r) =>
    r === '/'
      ? pathname === '/'
      : pathname === r || pathname.startsWith(r + '/')
  );
}

export default function BottomNav() {
  const pathname = usePathname() || '/';
  const { t } = useI18n();
  // Final menu set the sidebar works out from role + company-role permissions (null until known).
  const allowed = useSidebar((s) => s.allowedLabels);

  // Approvers: people who decide on any kind of request (leave, overtime, profile changes, sign-ups)
  const firstApproval = firstApprovalPath(allowed);
  const counts = useApprovalCounts(firstApproval ? allowed : null);
  const waiting = APPROVAL_KINDS.reduce(
    (n, k) => n + (counts[k.count] || 0),
    0
  );

  const approval: Tab | null = firstApproval
    ? {
        href: firstApproval,
        label: t('nav.approvals'),
        icon: TaskSquare,
        match: APPROVAL_TAB_PATHS,
        badge: waiting
      }
    : null;

  const summary: Tab = { href: '/', label: t('nav.summary'), icon: Element3 };
  const attendance: Tab = {
    href: '/summary/attendance',
    label: t('nav.attendance'),
    icon: CalendarTick
  };
  // Leave, overtime and request forms share one tab; /requests has a Leave | Overtime | Forms switch.
  const requests: Tab = {
    href: '/requests',
    label: t('nav.myRequests'),
    icon: DocumentText,
    match: ['/summary/leave', '/summary/overtime']
  };
  // Until roles are known, keep the last slot empty so it does not flip from My profile to Approval.
  const last: Tab | null =
    allowed === null
      ? null
      : approval ?? { href: '/profile', label: t('profile.title'), icon: User };
  const left: Tab[] = [summary, attendance];

  const renderTab = (tab: Tab) => {
    const active = isActive(pathname, tab);
    const Icon = tab.icon;
    return (
      <Link
        key={tab.href}
        href={tab.href}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex min-w-0 flex-1 flex-col items-center justify-end gap-1 pb-1.5 text-[11px] font-medium transition-colors',
          active
            ? 'text-indigo-600 dark:text-indigo-400'
            : 'text-gray-500 active:text-gray-700 dark:text-gray-400 dark:active:text-gray-200'
        )}
      >
        <span className="relative">
          <Icon
            size={22}
            variant={active ? 'Bold' : 'Linear'}
            color="currentColor"
          />
          {!!tab.badge && (
            <span className="absolute -right-2.5 -top-1.5 min-w-[18px] rounded-full bg-red-500 px-1 text-center text-[11px] font-semibold leading-[18px] text-white ring-2 ring-white dark:ring-background">
              {tab.badge > 99 ? '99+' : tab.badge}
            </span>
          )}
        </span>
        <span className="w-full truncate text-center">{tab.label}</span>
      </Link>
    );
  };

  return (
    <nav
      aria-label={t('nav.menu')}
      className="fixed inset-x-0 bottom-0 z-20 border-t border-gray-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-white/10 dark:bg-background/95"
    >
      <div className="mx-auto flex h-16 max-w-lg items-stretch px-1">
        {left.map(renderTab)}

        {/* Scan: big round button in the middle; press and hold to check in / out */}
        <ScanButton />

        {renderTab(requests)}
        {last ? renderTab(last) : <div className="flex-1" aria-hidden />}
      </div>
    </nav>
  );
}
