'use client';
import React, { Dispatch, SetStateAction, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { DashboardNav } from '@/components/dashboard-nav';
import { navItems } from '@/constants/data';
import { cn } from '@/lib/utils';
import { ChevronLeft } from 'lucide-react';
import { useSidebar } from '@/hooks/useSidebar';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import { getLoggedInUserSummary } from '@/features/auth/api/login';
import { useUserSession } from '@/features/auth/api/UserSession';
import {
  get_userRole,
  clear_userRole
} from '@/app/service/Redux/userDataSlice';
import { showToast } from '@/features/leave/api/leaveManage';
import { updateToken } from '@/lib/api/ihttp';
import { MANAGED_LABELS, useMyAccessState } from '@/hooks/useNavAccess';
import { useBranding } from '@/hooks/useBranding';
import { DESKTOP_ONLY_MENUS, usePhone } from '@/lib/device';
import { Skeleton } from '@/components/ui/skeleton';
import { Loading } from '@/components/ui/skeletons';

type SidebarProps = {
  className?: string;
};

export default function Sidebar({ className }: SidebarProps) {
  const {
    isMinimized,
    toggle,
    isMobileOpen,
    setMobileOpen,
    addMenu,
    removeMenu,
    setAllowedLabels
  } = useSidebar();
  useEffect(() => {
    addMenu();
    return removeMenu;
  }, [addMenu, removeMenu]);
  const { t } = useI18n();
  const pathname = usePathname();
  // close the phone menu after moving to another page
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname, setMobileOpen]);
  const [status, setStatus] = useState(false);
  const { userSessionCustom } = useUserSession();
  const dispatch = useDispatch();

  // Check role
  const [userRoles, setUserRoles] = useState<string[]>(['USER']);
  const [isLoading, setIsLoading] = useState(true);
  const reduxUserRoles = useSelector(
    (state: RootState) => state.usersLMS.userRole
  );

  let session = useSelector((state: RootState) => state.usersLMS.session);
  // Use the token from localStorage that the ihttps interceptor expects
  let user_token =
    typeof window !== 'undefined' ? localStorage.getItem('tid') : null;

  const fetchLoggedInUserData = async () => {
    try {
      setIsLoading(true);

      if (!user_token) {
        throw new Error('No authentication token available');
      }

      // Set the global token for the ihttps interceptor
      if (typeof window !== 'undefined') {
        // Update the global token variable that the interceptor uses
        localStorage.setItem('tid', user_token);
        updateToken(user_token);
      }

      const response = await getLoggedInUserSummary(user_token);
      // Assuming response.data.payload.roles is an array
      const roles = response.data.payload.roles;

      // Share userId to Leave balance by Id of user login
      const userId = response.data.payload.id;
      localStorage.setItem('userId', userId);

      dispatch(get_userRole(roles));
      setUserRoles(roles);
    } catch (error) {
      // showToast(`Error fetching user summary: ${error}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Clear Redux state on mount
  useEffect(() => {
    dispatch(clear_userRole());
  }, [dispatch]);

  useEffect(() => {
    // Always fetch data on mount if we have a token
    if (user_token) {
      setIsLoading(true); // Set loading to true when token is available
      fetchLoggedInUserData();
    } else {
      // If no token, wait a bit and check again (in case token is being loaded)
      const timer = setTimeout(() => {
        const retryToken = localStorage.getItem('tid');
        if (retryToken) {
          setIsLoading(true);
          fetchLoggedInUserData();
        } else {
          setIsLoading(false);
        }
      }, 1000);

      return () => clearTimeout(timer);
    }
  }, [user_token]);

  const { access, settled: accessSettled } = useMyAccessState(user_token);
  const brand = useBranding(user_token);
  const accessLabels = access?.labels ?? null;

  // Define the items based on roles
  const roleNavItems = (() => {
    // If still loading or no user token, return empty array to prevent showing wrong items
    if (isLoading || !user_token) {
      return [];
    }

    // Use Redux state if available, otherwise fall back to local state
    const currentUserRoles =
      reduxUserRoles && reduxUserRoles.length > 0 ? reduxUserRoles : userRoles;

    // If we don't have any roles yet, return empty array
    if (!currentUserRoles || currentUserRoles.length === 0) {
      return [];
    }

    const hasRole = (role: string) => currentUserRoles.includes(role);

    if (hasRole('HR_ADMIN') && hasRole('MANAGER_ADMIN')) {
      return navItems.filter((item) =>
        [
          'summary',
          'attendance',
          'checkin',
          'policies',
          'leave',
          'overtime',
          // 'calendardep',
          'leavems',
          'otms',
          'attms',
          'employees',
          'profilechanges',
          'devicems',
          'calendar',
          'snp'
          // 'leavebalances'
        ].includes(item.label)
      );
    } else if (hasRole('HR_ADMIN')) {
      return navItems.filter((item) =>
        [
          'summary',
          'attendance',
          'checkin',
          'policies',
          'leave',
          'overtime',
          // 'calendardep',
          'leavems',
          'otms',
          'attms',
          'employees',
          'profilechanges',
          'devicems',
          'calendar',
          'snp'
          // 'leavebalances'
        ].includes(item.label)
      );
    } else if (hasRole('MANAGER_ADMIN')) {
      return navItems.filter((item) =>
        [
          'summary',
          'attendance',
          'checkin',
          'policies',
          'leave',
          'overtime',
          // 'calendardep',
          'leavems',
          'otms',
          'attms',
          'calendar'
          // 'leavebalances'
        ].includes(item.label)
      );
    } else {
      return navItems.filter((item) =>
        [
          'summary',
          'attendance',
          'checkin',
          'policies',
          'leave',
          'overtime',
          'calendar'
          // 'calendardep',
          // 'leavebalances'
        ].includes(item.label)
      );
    }
  })();

  // Management menus follow the company role's permissions when they are known.
  const permissionNavItems = !accessLabels
    ? roleNavItems
    : [
        ...roleNavItems.filter((item) => !MANAGED_LABELS.includes(item.label)),
        ...navItems.filter(
          (item) =>
            MANAGED_LABELS.includes(item.label) && accessLabels.has(item.label)
        )
      ];

  // Everyone can open the organization (org chart, reporting lines, own delegations);
  // what they can change there follows their permissions.
  const filteredNavItems =
    roleNavItems.length === 0 ||
    permissionNavItems.some((i) => i.label === 'organization')
      ? permissionNavItems
      : [
          ...permissionNavItems,
          ...navItems.filter((i) => i.label === 'organization')
        ];

  // The company: its logo when the menu is open, its icon when closed, else its name
  const brandBlock = (min: boolean) => (
    <div
      className={cn(
        'flex h-[72px] items-center border-b',
        min ? 'justify-center px-1' : 'px-4'
      )}
    >
      {!brand ? (
        <Skeleton
          className={cn('rounded-lg', min ? 'h-10 w-10' : 'h-9 w-36')}
        />
      ) : min ? (
        brand.icon ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={brand.icon}
            alt={brand.name || 'Company'}
            title={brand.name}
            className="h-10 w-10 rounded-lg object-contain"
          />
        ) : (
          <span
            title={brand.name}
            className="line-clamp-3 w-full break-words px-1.5 text-center text-[11px] font-bold leading-tight text-gray-900 dark:text-gray-100"
          >
            {brand.name}
          </span>
        )
      ) : brand.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={brand.logo}
          alt={brand.name || 'Company logo'}
          title={brand.name}
          className="max-h-11 max-w-full object-contain object-left"
        />
      ) : (
        <span className="line-clamp-2 text-base font-bold leading-snug text-gray-900 dark:text-gray-100">
          {brand.name}
        </span>
      )}
    </div>
  );

  // Tell the page guard which menus this user may open, once roles and permissions are known.
  const allowedKey = filteredNavItems.map((i) => i.label).join(',');
  // Phones: no set-up screens; computers: no check-in (done from the phone)
  const phone = usePhone();
  const shownNavItems = filteredNavItems.filter((i) =>
    phone ? !DESKTOP_ONLY_MENUS.has(i.label) : i.label !== 'checkin'
  );
  const ready = !isLoading && accessSettled && roleNavItems.length > 0;
  useEffect(() => {
    setAllowedLabels(ready ? new Set(allowedKey.split(',')) : null);
  }, [ready, allowedKey, setAllowedLabels]);
  useEffect(() => () => setAllowedLabels(null), [setAllowedLabels]);

  const handleToggle = () => {
    setStatus(true);
    toggle();
    setTimeout(() => setStatus(false), 500);
  };

  return (
    <>
      <nav
        className={cn(
          'relative z-10 hidden h-screen flex-none flex-col border-r bg-white pt-16 dark:bg-background md:flex',
          status && 'duration-500',
          !isMinimized ? 'w-[248px]' : 'w-[76px]',
          className
        )}
      >
        <button
          type="button"
          aria-label={isMinimized ? 'Expand menu' : 'Collapse menu'}
          onClick={handleToggle}
          className="absolute -right-3 top-[88px] z-20 flex h-6 w-6 items-center justify-center rounded-full border bg-background text-gray-500 shadow-sm hover:text-indigo-600"
        >
          <ChevronLeft
            size={14}
            className={cn('transition-transform', isMinimized && 'rotate-180')}
          />
        </button>

        {brandBlock(isMinimized)}

        <div className="flex-1 overflow-y-auto px-3 py-4">
          {isLoading ? (
            // menu rows like DashboardNav: icon, then the label when the menu is open
            <Loading className="space-y-0.5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className={cn(
                    'flex h-10 items-center gap-3 px-3',
                    isMinimized && 'justify-center px-0'
                  )}
                >
                  <Skeleton className="h-5 w-5 shrink-0" />
                  {!isMinimized && (
                    <Skeleton
                      className={cn('h-3.5', i % 2 ? 'w-24' : 'w-32')}
                    />
                  )}
                </div>
              ))}
            </Loading>
          ) : (
            <DashboardNav items={shownNavItems} isMinimized={isMinimized} />
          )}
        </div>
      </nav>
      {/* Small screens: the same menu in a drawer, opened from the top bar */}
      <Sheet open={isMobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="flex w-[280px] flex-col p-0">
          <SheetTitle className="sr-only">{t('nav.menu')}</SheetTitle>
          {brandBlock(false)}
          <div className="flex-1 overflow-y-auto px-3 py-4">
            <DashboardNav
              items={shownNavItems}
              isMobileNav
              setOpen={setMobileOpen as Dispatch<SetStateAction<boolean>>}
            />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
