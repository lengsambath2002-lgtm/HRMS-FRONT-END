'use client';
/**
 * Shared parts of Employee Management (docs/UI_REVIEW.md "Employee Management — redesign"):
 * the sign-in state of a person (one word + the next step), the org tree of units in order,
 * "team · center" for a person's unit, and the approver lines.
 */
import React from 'react';
import { Danger, Lock1, Sms, TickCircle, UserAdd, Clock } from 'iconsax-react';
import { Badge } from '@/components/ui/badge';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import type { Tone } from '@/lib/ui/status';
import { cn } from '@/lib/utils';
import type { Department, Employee } from '@/features/employees/api/management';

/** Status tab of the employee list. */
export type EmpTab = 'all' | 'canSignIn' | 'noLogin' | 'pending' | 'inactive';
export const EMP_TABS: EmpTab[] = [
  'all',
  'canSignIn',
  'noLogin',
  'pending',
  'inactive'
];

/** One word for where a person stands with signing in. */
export type SignIn =
  | 'canSignIn'
  | 'tempPassword'
  | 'locked'
  | 'noEmail'
  | 'noLogin'
  | 'pending'
  | 'inactive';

const hasEmail = (e: Pick<Employee, 'email'>) => !!e.email?.trim();

/**
 * NO_LOGIN / NO_PASSWORD (or an account that was switched off while the person is active) mean the
 * person cannot sign in yet; without an email the next step is "Add email".
 */
export function signInOf(e: Employee): SignIn {
  if (e.activeStatus === 'N') return 'inactive';
  switch (e.loginStatus) {
    case 'ACTIVE':
      return 'canSignIn';
    case 'MUST_CHANGE_PASSWORD':
      return 'tempPassword';
    case 'LOCKED':
      return 'locked';
    case 'PENDING':
      return 'pending';
    default:
      return hasEmail(e) ? 'noLogin' : 'noEmail';
  }
}

/** The status tab a person is counted under ("Pending sign-up" also holds the sign-up requests). */
export function tabOf(e: Employee): Exclude<EmpTab, 'all'> {
  const s = signInOf(e);
  if (s === 'inactive') return 'inactive';
  if (s === 'pending') return 'pending';
  if (s === 'noEmail' || s === 'noLogin') return 'noLogin';
  return 'canSignIn';
}

const TONE: Record<SignIn, Tone> = {
  canSignIn: 'success',
  tempPassword: 'info',
  locked: 'danger',
  noEmail: 'warning',
  noLogin: 'warning',
  pending: 'info',
  inactive: 'neutral'
};

const ICON: Record<SignIn, React.ElementType> = {
  canSignIn: TickCircle,
  tempPassword: Sms,
  locked: Lock1,
  noEmail: Danger,
  noLogin: UserAdd,
  pending: Clock,
  inactive: Lock1
};

/** The sign-in state as a badge (icon + word, never colour alone) with the next step under it. */
export function SignInState({
  e,
  withNext = true,
  className,
  nextClassName
}: {
  e: Employee;
  withNext?: boolean;
  className?: string;
  /** e.g. hide the next step on phone cards, where the badge sits beside the name */
  nextClassName?: string;
}) {
  const { t } = useI18n();
  const s = signInOf(e);
  const Icon = ICON[s];
  const next =
    s === 'tempPassword' || s === 'locked' || s === 'noEmail' || s === 'noLogin'
      ? t(`empm.next.${s}`)
      : null;
  return (
    <div className={cn('min-w-0', className)}>
      <Badge
        tone={TONE[s]}
        icon={<Icon size={13} color="currentColor" aria-hidden />}
      >
        {t(`empm.state.${s}`)}
      </Badge>
      {withNext && next && (
        <div
          className={cn('mt-1 text-xs text-muted-foreground', nextClassName)}
        >
          {next}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ units

/** A unit of the company with its place in the org tree. */
export type UnitNode = {
  id: number;
  name: string;
  code: string;
  type: string;
  depth: number;
  parentId: number | null;
};

type DeptRow = Department & {
  parentId?: number | null;
  unitType?: string | null;
  unitTypeOrDefault?: string | null;
  sortOrder?: number | null;
  active?: boolean | null;
};

/**
 * The org tree in order: a unit, then the units under it (depth counts the indent). Units link by
 * parentId, or by parentDepartmentCode for older data.
 */
export function unitTree(departments: Department[]): UnitNode[] {
  const list = departments as DeptRow[];
  const byCode = new Map(list.map((d) => [d.departmentCode, d.id]));
  const ids = new Set(list.map((d) => d.id));
  const parentOf = (d: DeptRow): number | null => {
    const p =
      d.parentId ??
      (d.parentDepartmentCode ? byCode.get(d.parentDepartmentCode) : null) ??
      null;
    return p != null && ids.has(p) && p !== d.id ? p : null;
  };
  const kids = new Map<number | null, DeptRow[]>();
  list.forEach((d) => {
    const p = parentOf(d);
    kids.set(p, [...(kids.get(p) ?? []), d]);
  });
  const out: UnitNode[] = [];
  const seen = new Set<number>();
  const walk = (p: number | null, depth: number) =>
    (kids.get(p) ?? [])
      .sort(
        (a, b) =>
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
          String(a.name).localeCompare(String(b.name))
      )
      .forEach((d) => {
        if (seen.has(d.id)) return;
        seen.add(d.id);
        out.push({
          id: d.id,
          name: d.name || d.departmentCode,
          code: d.departmentCode,
          type: (d.unitTypeOrDefault || d.unitType || 'DEPARTMENT') as string,
          depth,
          parentId: p
        });
        if (depth < 8) walk(d.id, depth + 1);
      });
  walk(null, 0);
  // anything left over (a loop in the data) still shows, at the top level
  list.forEach((d) => {
    if (!seen.has(d.id))
      out.push({
        id: d.id,
        name: d.name,
        code: d.departmentCode,
        type: (d.unitType || 'DEPARTMENT') as string,
        depth: 0,
        parentId: null
      });
  });
  return out;
}

/** "Web Team · Engineering": the unit and the unit it belongs to. */
export function unitLine(units: Map<number, UnitNode>, id?: number | null) {
  const u = id != null ? units.get(id) : undefined;
  if (!u) return { unit: null as string | null, parent: null as string | null };
  const p = u.parentId != null ? units.get(u.parentId) : undefined;
  return { unit: u.name, parent: p?.name ?? null };
}

/** <option>s of the org tree, indented with non-breaking spaces (works in every native select). */
export function unitOptions(units: UnitNode[]) {
  return units.map((u) => (
    <option key={u.id} value={String(u.id)}>
      {`${'\u00a0\u00a0\u00a0'.repeat(u.depth)}${u.depth ? '└ ' : ''}${u.name}`}
    </option>
  ));
}

/** All unit ids at or under `id` (filtering by a center shows its teams' people too). */
export function unitAndBelow(units: UnitNode[], id: number): Set<number> {
  const out = new Set<number>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    units.forEach((u) => {
      if (u.parentId != null && out.has(u.parentId) && !out.has(u.id)) {
        out.add(u.id);
        grew = true;
      }
    });
  }
  return out;
}

// -------------------------------------------------------------- approvers

export type Approver = { name: string; loginId?: string | null };

/** managerUserDto.managers (or a leave-balance reply's managers) in level order. */
export function approversFrom(list: any[] | null | undefined): Approver[] {
  return (list ?? [])
    .filter((m) => m && (m.managerName || m.name))
    .map((m, i) => ({ m, i }))
    .sort(
      (a, b) => (a.m.level ?? a.i + 1) - (b.m.level ?? b.i + 1) || a.i - b.i
    )
    .map(({ m }) => ({
      name: String(m.managerName || m.name),
      loginId: m.loginId ?? m.managerLoginId ?? null
    }));
}

/** "1st Dara Kim / 2nd Narith Phan" in a table cell. */
export function ApproverLines({ list }: { list: Approver[] | undefined }) {
  const { t } = useI18n();
  if (list === undefined)
    return <span className="text-muted-foreground">…</span>;
  if (list.length === 0)
    return (
      <span className="text-xs text-muted-foreground">
        {t('empm.noApprover')}
      </span>
    );
  return (
    <ul className="min-w-0 space-y-0.5">
      {list.slice(0, 2).map((a, i) => (
        <li key={i} className="flex min-w-0 items-baseline gap-1.5">
          <span className="shrink-0 text-[11px] font-medium text-muted-foreground">
            {i === 0 ? t('empm.first') : t('empm.second')}
          </span>
          <span className="min-w-0 break-words text-sm text-foreground">
            {a.name}
          </span>
        </li>
      ))}
    </ul>
  );
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
