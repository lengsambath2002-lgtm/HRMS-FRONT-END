'use client';
import React, { useEffect, useState } from 'react';
import { DashboardNav } from '@/components/dashboard-nav';
import { navItems } from '@/constants/data';
import { cn } from '@/lib/utils';
import { ChevronLeft } from 'lucide-react';
import { useSidebar } from '@/hooks/useSidebar';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/app/service/Redux/store/store';
import { getLoggedInUserSummary } from '@/backend/login';
import { useUserSession } from '@/backend/BizWeb/UserSession';
import {
  get_userRole,
  clear_userRole
} from '@/app/service/Redux/userDataSlice';
import { showToast } from '@/backend/leaveManage';
import { updateToken } from '@/backend/ihttp';
import { MANAGED_LABELS, useNavAccess } from '@/hooks/useNavAccess';

type SidebarProps = {
  className?: string;
};

export default function Sidebar({ className }: SidebarProps) {
  const { isMinimized, toggle } = useSidebar();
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

  const accessLabels = useNavAccess(user_token);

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
          'leave',
          'overtime',
          // 'calendardep',
          'leavems',
          'otms',
          'attms',
          'ums',
          'devicems',
          'khmerholiday'
          // 'leavebalances'
        ].includes(item.label)
      );
    } else if (hasRole('HR_ADMIN')) {
      return navItems.filter((item) =>
        [
          'summary',
          'attendance',
          'leave',
          'overtime',
          // 'calendardep',
          'leavems',
          'otms',
          'attms',
          'ums',
          'devicems',
          'khmerholiday'
          // 'leavebalances'
        ].includes(item.label)
      );
    } else if (hasRole('MANAGER_ADMIN')) {
      return navItems.filter((item) =>
        [
          'summary',
          'attendance',
          'leave',
          'overtime',
          // 'calendardep',
          'leavems',
          'otms',
          'attms',
          'khmerholiday'
          // 'leavebalances'
        ].includes(item.label)
      );
    } else {
      return navItems.filter((item) =>
        [
          'summary',
          'attendance',
          'leave',
          'overtime',
          'khmerholiday'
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
    roleNavItems.length === 0 || permissionNavItems.some((i) => i.label === 'organization')
      ? permissionNavItems
      : [...permissionNavItems, ...navItems.filter((i) => i.label === 'organization')];

  const handleToggle = () => {
    setStatus(true);
    toggle();
    setTimeout(() => setStatus(false), 500);
  };

  return (
    <nav
      className={cn(
        `relative z-10 hidden h-screen flex-none border-r pt-20 md:block`,
        status && 'duration-500',
        !isMinimized ? 'w-[225px]' : 'w-[75px]',
        className
      )}
    >
      <ChevronLeft
        className={cn(
          'absolute -right-3 top-20 cursor-pointer rounded-full border bg-background text-3xl text-foreground',
          isMinimized && 'rotate-180'
        )}
        onClick={handleToggle}
      />
      <div className="space-y-4">
        <div className="px-3">
          <div className="space-y-1">
            {/* Show loading skeleton while fetching roles */}
            {isLoading ? (
              <div className="space-y-2">
                <div className="h-10 w-full animate-pulse rounded-md bg-gray-200"></div>
                <div className="h-10 w-full animate-pulse rounded-md bg-gray-200"></div>
                <div className="h-10 w-full animate-pulse rounded-md bg-gray-200"></div>
              </div>
            ) : (
              /* Render side bar menu */
              <DashboardNav
                items={filteredNavItems}
                isMinimized={isMinimized}
              />
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
