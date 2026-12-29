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
import { CountBadge } from '@/components/ui/badge';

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
const APPROVAL_TAB_PATHS = [...APPROVAL_PATHS, '/approvals'];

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
        label: t('nav.short.approvals'),
        icon: TaskSquare,
        match: APPROVAL_TAB_PATHS,
        badge: waiting
      }
    : null;

  const summary: Tab = {
    href: '/',
    label: t('nav.short.summary'),
    icon: Element3
  };
  const attendance: Tab = {
    href: '/summary/attendance',
    label: t('nav.short.attendance'),
    icon: CalendarTick
  };
  // Request: leave, overtime and HR forms in one list (/requests, filtered by kind).
  const requests: Tab = {
    href: '/requests',
    label: t('nav.short.myRequests'),
    icon: DocumentText
  };
  // Until roles are known, keep the last slot empty so it does not flip from My profile to Approval.
  const last: Tab | null =
    allowed === null
      ? null
      : approval ?? {
          href: '/profile',
          label: t('nav.short.profile'),
          icon: User
        };
  const left: Tab[] = [summary, attendance];

  const renderTab = (tab: Tab) => {
    const active = isActive(pathname, tab);
    const Icon = tab.icon;
    return (
      <Link
        key={tab.href}
        href={tab.href}
        aria-current={active ? 'page' : undefined}
        // say the count once: "Approvals, 1 waiting"
        aria-label={
          tab.badge
            ? t('nav.itemWaiting', { title: tab.label, n: tab.badge })
            : undefined
        }
        className={cn(
          'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-0.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          active
            ? 'font-semibold text-primary-text'
            : 'text-muted-foreground active:text-foreground'
        )}
      >
        <span className="relative">
          <Icon
            size={24}
            variant={active ? 'Bold' : 'Linear'}
            color="currentColor"
          />
          {!!tab.badge && (
            <CountBadge
              aria-hidden
              count={tab.badge}
              className="absolute -right-3 -top-1.5 ring-2 ring-background"
            />
          )}
        </span>
        <span className="line-clamp-1 w-full break-words text-center leading-4">
          {tab.label}
        </span>
      </Link>
    );
  };

  return (
    <nav
      aria-label={t('nav.menu')}
      className="fixed inset-x-0 bottom-0 z-header border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] shadow-sm backdrop-blur"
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
