'use client';

/**
 * Name / avatar cell and role helpers for the shared user tables (moved out of client.tsx).
 * UserCellRenderer used to be declared inside UserClient, which made it a new component on every
 * render, so React rebuilt every name cell of the table on each change.
 */
import React from 'react';
import { User } from '@nextui-org/react';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/lib/i18n/LanguageProvider';

export type UserData = {
  // UMS API structure
  userId?: string;
  name?: string;
  email?: string;
  eml?: string;
  prfl_PHTG?: string;
  profilePhoto?: string;
  role?: string;
  // Additional properties from other APIs
  [key: string]: any;
};

// Mapping function to normalize user data
export const normalizeUserData = (
  userData: UserData,
  type: string,
  activeTab: string
): {
  name: string;
  email: string;
  avatarSrc: string;
} => {
  // Different normalization logic based on API type and active tab
  if (type === 'ums') {
    if (activeTab !== 'user_approval') {
      return {
        name: userData.name || userData.flnm || 'Unknown',
        email: userData.email || userData.eml || '',
        avatarSrc: userData.profilePhoto || userData.prfl_PHTG || ''
      };
    } else {
      return {
        name: userData.flnm || userData.name || 'Unknown',
        email: userData.eml || userData.email || '',
        avatarSrc: userData.prfl_PHTG || userData.profilePhoto || ''
      };
    }
  }

  // Default fallback for other types
  return {
    name: userData.name || 'Unknown',
    email: userData.email || '',
    avatarSrc: userData.profilePhoto || ''
  };
};

// Role mapping for display
export const roleLabels: Record<string, string> = {
  HR_ADMIN: 'HR',
  USER: 'User',
  MANAGER_ADMIN: 'Manager'
};

// Format current role(s) for Assign Role modal (comma-separated labels)
export const formatAssignRoleCurrentDisplay = (roles: string | string[]) => {
  if (!roles) return '';
  const arr = Array.isArray(roles) ? roles : [roles];
  return arr
    .map((r) => roleLabels[r] || r)
    .filter(Boolean)
    .join(', ');
};

// Helper: return list of role labels to show (HR, Manager). User role is hidden.
export const getRoleDisplayList = (userData: UserData): string[] => {
  const roleArray = userData.role;
  if (!roleArray || !Array.isArray(roleArray) || roleArray.length === 0)
    return [];
  return roleArray
    .map((r) => roleLabels[r] || r)
    .filter((label) => label && label !== 'User');
};

// Helper function to get role display text (single, for backward compatibility)
export const getRoleDisplay = (userData: UserData) => {
  const list = getRoleDisplayList(userData);
  return list.length > 0 ? list[0] : null;
};

/** Name, email and role badges of an account in the accounts table (client.tsx, type "ums"). */
export const UserCellRenderer: React.FC<{
  userData: UserData;
  type: 'ums';
  activeTab: string;
}> = ({ userData, type, activeTab }) => {
  const { t } = useI18n();
  const { name, email, avatarSrc } = normalizeUserData(
    userData,
    type,
    activeTab
  );
  // HR / Manager badges (the plain User role is not shown), in the app language
  const roles: string[] = Array.isArray(userData.role)
    ? userData.role.filter((r: string) => r && r !== 'USER')
    : [];
  const roleText = (r: string) =>
    r === 'HR_ADMIN' || r === 'MANAGER_ADMIN'
      ? t(`empxPeople.role.${r}`)
      : roleLabels[r] || r;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      <User
        avatarProps={{
          radius: 'full',
          size: 'sm',
          src: avatarSrc
        }}
        classNames={{
          description: 'text-muted-foreground break-all',
          name: 'text-foreground font-medium break-words'
        }}
        name={name === 'Unknown' ? t('empxPeople.unknown') : name}
      >
        {email}
      </User>
      {roles.length > 0 && (
        <span className="flex flex-wrap items-center gap-1">
          {roles.map((r) => (
            <Badge key={r} tone="success">
              {roleText(r)}
            </Badge>
          ))}
        </span>
      )}
    </div>
  );
};
