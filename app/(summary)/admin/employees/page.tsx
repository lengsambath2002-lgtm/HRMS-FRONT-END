'use client';
/**
 * Employee Management (docs/UI_REVIEW.md "Employee Management — redesign (as built)").
 * Employees: the sign-in roll-out progress, one strong status control (All / Can sign in / No login
 * yet / Pending sign-up / Inactive), quiet unit / role / position selects (a Filters sheet on phones)
 * and a dense list whose row action is the next sign-in step (Add email / Create login). A row opens
 * the person's details. Departments: the org tree (edited on the Organization page). Accounts: the
 * sign-up requests, accounts and locked accounts.
 */
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Add, Copy, Link21, People } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import ResponsiveList, {
  type Column,
  type RowAction
} from '@/components/lists/ResponsiveList';
import { SearchBox } from '@/components/lists/RequestFilters';
import { NativeSelect } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Banner } from '@/components/ui/banner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { cn } from '@/lib/utils';
import UserAccountsPanel from '@/features/employees/components/UserAccountsPanel';
import EmployeeFormDialog from '@/features/employees/components/EmployeeFormDialog';
import AddEmailDialog from '@/features/employees/components/AddEmailDialog';
import EmployeeDetail, {
  type DetailAction
} from '@/features/employees/components/EmployeeDetail';
import {
  Approver,
  ApproverLines,
  EmpTab,
  EMP_TABS,
  SignInState,
  UnitNode,
  approversFrom,
  signInOf,
  tabOf,
  unitAndBelow,
  unitLine,
  unitOptions,
  unitTree
} from '@/features/employees/components/employeeParts';
import FilterSheet, {
  FilterGroup
} from '@/features/requests/components/FilterSheet';
import {
  PersonAvatar,
  StatusTabs
} from '@/features/requests/components/requestRows';
import { useSearchParams } from 'next/navigation';
import AssignmentDialog from '@/features/org/components/AssignmentDialog';
import {
  data as payloadOf,
  OrgTree,
  orgPeople,
  orgTree,
  OrgUnit,
  Person
} from '@/features/org/api/org';
import { getListUsers, notifyTemporaryPassword } from '@/lib/api/ihttp';
import { sharedRequest } from '@/lib/sharedRequest';
import { whenNoNextUiModal } from '@/lib/ui/overlay';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';
import { getUseManage } from '@/features/employees/api/userManage';
import {
  CompanyRole,
  Department,
  Employee,
  activateEmployee,
  createDepartment,
  createEmployeeLogin,
  deactivateEmployee,
  deleteDepartment,
  errorMessage,
  getMyAccess,
  getMyCompany,
  listDepartments,
  listEmployees,
  listRoles,
  updateDepartment
} from '@/features/employees/api/management';

/** A sign-up request (someone joined with the company code and waits for HR). */
type SignupRequest = {
  userId: string;
  flnm?: string;
  eml?: string;
  dvsn_NM?: string;
  jbcl_NM?: string;
  createdAt?: string;
};

/** Cards (below md) instead of the table: phones and narrow windows. */
function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setNarrow(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return narrow;
}

/** Employee management: employee records, departments and the company code for sign-up. */
export default function EmployeesPage() {
  const { t, lang } = useI18n();
  const params = useSearchParams();
  const narrow = useNarrow();
  const [tab, setTab] = useState<string>(params.get('tab') || 'employees');
  // the Accounts tab (sign-up requests, approvals, locked accounts) was the User Management page
  const [access, setAccess] = useState<{
    employees: boolean;
    accounts: boolean;
  } | null>(null);
  const [company, setCompany] = useState<{
    name: string;
    code: string;
    plan?: string | null;
    employeeLimit?: number | null;
    trialEndsAt?: string | null;
    activeEmployeeCount?: number;
  } | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [roles, setRoles] = useState<CompanyRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [approvers, setApprovers] = useState<Map<string, Approver[]> | null>(
    null
  );
  const [signups, setSignups] = useState<SignupRequest[]>([]);

  // list filters: the status tab is the main one
  const [status, setStatus] = useState<EmpTab>('all');
  const [q, setQ] = useState('');
  const [unitFilter, setUnitFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [positionFilter, setPositionFilter] = useState('');

  // windows (one at a time: see lib/ui/overlay.ts)
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [detail, setDetail] = useState<Employee | null>(null);
  const [emailFor, setEmailFor] = useState<Employee | null>(null);

  // department modal
  const [deptEditing, setDeptEditing] = useState<Department | null>(null);
  const [isDeptOpen, setDeptOpen] = useState(false);
  const [deptForm, setDeptForm] = useState({ name: '', departmentCode: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setLoadError(null);
    try {
      const [emp, dept, role] = await Promise.all([
        listEmployees({}),
        listDepartments(),
        listRoles()
      ]);
      setEmployees(emp.data.payload || []);
      setDepartments(dept.data.payload || []);
      setRoles(role.data.payload || []);
    } catch (e) {
      const msg = errorMessage(e, t('emp.loadFailed'));
      setLoadError(msg);
      if (quiet) toast.error(msg);
    } finally {
      setLoading(false);
    }
    // approvers of everyone, for the list (one call; the detail asks per person)
    getUseManage()
      .then((r: any) => {
        const m = new Map<string, Approver[]>();
        (r?.data?.payload ?? []).forEach((u: any) => {
          if (u?.loginId)
            m.set(
              String(u.loginId).toLowerCase(),
              approversFrom(u.managerUserDto?.managers)
            );
        });
        setApprovers(m);
      })
      .catch(() => setApprovers(new Map()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    getMyAccess()
      .then((r) => {
        const p = r.data?.payload || {};
        const list: string[] = p.permissions || [];
        const hr = p.baseRole === 'HR_ADMIN';
        const a = {
          employees: hr || list.includes('employees.manage'),
          accounts: hr || list.includes('users.manage')
        };
        setAccess(a);
        if (!a.employees && a.accounts) setTab('accounts');
      })
      .catch(() => setAccess({ employees: true, accounts: true }));
  }, []);

  useEffect(() => {
    if (access && !access.employees) {
      setLoading(false);
      return;
    }
    if (!access) return;
    load();
    getMyCompany()
      .then((r) => setCompany(r.data.payload))
      .catch(() => setCompany(null));
  }, [load, access]);

  // sign-up requests (shared with the sidebar badge's request)
  useEffect(() => {
    if (!access?.accounts) return;
    sharedRequest('badge:users', () => getListUsers())
      .then((r: any) =>
        setSignups(
          (r?.data?.payload ?? []).filter((u: any) => u?.isUsed === 'N')
        )
      )
      .catch(() => setSignups([]));
  }, [access]);

  // ------------------------------------------------------------- derived

  const units = useMemo(() => unitTree(departments), [departments]);
  const unitById = useMemo(
    () => new Map(units.map((u) => [u.id, u] as [number, UnitNode])),
    [units]
  );
  const positions = useMemo(
    () =>
      Array.from(
        new Set(employees.map((e) => e.position?.trim()).filter(Boolean))
      ).sort((a, b) => String(a).localeCompare(String(b))) as string[],
    [employees]
  );
  const approversOf = useCallback(
    (e: Employee) =>
      approvers
        ? approvers.get(String(e.userId || '').toLowerCase()) ?? []
        : undefined,
    [approvers]
  );

  // the quiet filters and the search (the status tab is applied after, so its counts follow them)
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    const inUnit = unitFilter ? unitAndBelow(units, Number(unitFilter)) : null;
    return employees.filter(
      (e) =>
        (!inUnit || (e.departmentId != null && inUnit.has(e.departmentId))) &&
        (!roleFilter || String(e.roleId) === roleFilter) &&
        (!positionFilter || (e.position || '').trim() === positionFilter) &&
        (!s ||
          [
            e.fullName,
            e.userId,
            e.email,
            e.employeeNo,
            e.position,
            e.departmentName
          ]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(s)))
    );
  }, [employees, q, unitFilter, roleFilter, positionFilter, units]);

  const pendingRequests = useMemo(() => {
    const s = q.trim().toLowerCase();
    return signups.filter(
      (r) =>
        !s ||
        [r.flnm, r.userId, r.eml, r.dvsn_NM, r.jbcl_NM]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(s))
    );
  }, [signups, q]);

  const counts = useMemo(() => {
    const c: Record<EmpTab, number> = {
      all: filtered.length,
      canSignIn: 0,
      noLogin: 0,
      pending: 0,
      inactive: 0
    };
    filtered.forEach((e) => (c[tabOf(e)] += 1));
    c.pending += pendingRequests.length;
    return c;
  }, [filtered, pendingRequests]);

  // No login yet: the quick wins first (they have an email: one click), then those without email.
  // All: inactive people last.
  const visible = useMemo(() => {
    const rank: Record<string, number> = {
      noEmail: 0,
      noLogin: 1,
      locked: 2,
      tempPassword: 3,
      pending: 3,
      canSignIn: 4,
      inactive: 9
    };
    const rows =
      status === 'all' ? filtered : filtered.filter((e) => tabOf(e) === status);
    return status === 'noLogin'
      ? [...rows].sort(
          (a, b) =>
            rank[signInOf(b)] - rank[signInOf(a)] ||
            a.fullName.localeCompare(b.fullName)
        )
      : status === 'all'
      ? [...rows].sort(
          (a, b) =>
            Number(a.activeStatus === 'N') - Number(b.activeStatus === 'N')
        )
      : rows;
  }, [filtered, status]);

  // the roll-out: of the active people, how many can sign in
  const progress = useMemo(() => {
    const active = employees.filter((e) => e.activeStatus !== 'N');
    const can = active.filter((e) => tabOf(e) === 'canSignIn').length;
    const missing = active.filter((e) => tabOf(e) === 'noLogin').length;
    return { total: active.length, can, missing };
  }, [employees]);

  const memberCount = useMemo(() => {
    const m: Record<number, number> = {};
    employees.forEach((e) => {
      if (e.departmentId && e.activeStatus !== 'N')
        m[e.departmentId] = (m[e.departmentId] || 0) + 1;
    });
    return m;
  }, [employees]);

  const inviteLink =
    company && typeof window !== 'undefined'
      ? `${window.location.origin}/signup/employee?code=${company.code}`
      : '';

  const copy = (text: string, done: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success(done))
      .catch(() => toast.error(t('emp.copyFailed')));
  };

  // ------------------------------------------------------------ employees

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };
  const openEdit = (e: Employee) => {
    setEditing(e);
    setFormOpen(true);
  };

  // organization assignment (transfer, promotion, history)
  const [orgFor, setOrgFor] = useState<number | null>(null);
  const [orgData, setOrgData] = useState<{
    units: OrgUnit[];
    people: Person[];
  } | null>(null);
  const openAssignment = async (id: number) => {
    try {
      if (!orgData) {
        const [tree, p] = await Promise.all([orgTree(), orgPeople()]);
        setOrgData({
          units: payloadOf<OrgTree>(tree).units,
          people: payloadOf<Person[]>(p) || []
        });
      }
      setOrgFor(id);
    } catch (err) {
      toast.error(errorMessage(err, t('emp.assignFailed')));
    }
  };

  const runAction = async (e: Employee, action: DetailAction) => {
    try {
      if (action === 'edit') return openEdit(e);
      if (action === 'addEmail') return setEmailFor(e);
      if (action === 'org') return openAssignment(e.id);
      if (action === 'deactivate') {
        if (
          !(await confirmAction(
            t('emp.deactivateConfirm', { name: e.fullName })
          ))
        )
          return;
        await deactivateEmployee(e.id);
        toast.success(t('emp.deactivated', { name: e.fullName }));
      }
      if (action === 'activate') {
        await activateEmployee(e.id);
        toast.success(t('emp.reactivated', { name: e.fullName }));
      }
      if (action === 'createLogin' || action === 'newPassword') {
        const ok = await confirmAction(
          action === 'createLogin'
            ? t('empm.createLoginConfirm', {
                name: e.fullName,
                email: e.email || ''
              })
            : t('emp.sendPasswordConfirm', { name: e.fullName }),
          {
            danger: false,
            confirmLabel:
              action === 'createLogin'
                ? t('empm.act.createLogin')
                : t('empm.act.newPassword')
          }
        );
        if (!ok) return;
        const res = await createEmployeeLogin(e.id);
        notifyTemporaryPassword(res.data.payload, e.fullName);
      }
      // keep the open detail in step with the new state
      setDetail((d) => (d && d.id === e.id ? null : d));
      load(true);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  /** From the detail window: windows that replace it open once it has closed. */
  const fromDetail = (e: Employee, a: DetailAction) => {
    if (a === 'edit' || a === 'addEmail' || a === 'org') {
      setDetail(null);
      whenNoNextUiModal(() => runAction(e, a));
      return;
    }
    runAction(e, a);
  };

  // ---------------------------------------------------------- departments

  const openDept = (d: Department | null) => {
    setDeptEditing(d);
    setDeptForm({
      name: d?.name || '',
      departmentCode: d?.departmentCode || ''
    });
    setDeptOpen(true);
  };

  const saveDept = async () => {
    setSaving(true);
    try {
      if (deptEditing) {
        await updateDepartment(deptEditing.id, deptForm);
        toast.success(t('emp.deptUpdated'));
      } else {
        await createDepartment(deptForm);
        toast.success(t('emp.deptCreated'));
      }
      setDeptOpen(false);
      load(true);
    } catch (e) {
      toast.error(errorMessage(e, t('emp.deptSaveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const removeDept = async (d: Department) => {
    if (!(await confirmAction(t('emp.deptDeleteConfirm', { name: d.name }))))
      return;
    try {
      await deleteDepartment(d.id);
      toast.success(t('emp.deptDeleted'));
      load(true);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  // ------------------------------------------------------------ list setup

  const tabs = [
    ...(!access || access.employees
      ? [
          {
            key: 'employees',
            label: t('emp.tabEmployees', { n: employees.length })
          },
          {
            key: 'departments',
            label: t('emp.tabDepartments', { n: departments.length })
          }
        ]
      : []),
    ...(!access || access.accounts
      ? [{ key: 'accounts', label: t('emp.tabAccounts') }]
      : [])
  ];
  // a tab the user cannot open is hidden; fall back to the first one they can
  const activeTab = tabs.some((x) => x.key === tab) ? tab : tabs[0]?.key || tab;

  const employeeColumns: Column<Employee>[] = [
    {
      key: 'name',
      header: t('empm.col.employee'),
      phone: 'title',
      cell: (e) => (
        <div
          className={cn(
            'flex min-w-0 items-center gap-3',
            e.activeStatus === 'N' && 'opacity-60'
          )}
        >
          <PersonAvatar
            name={e.fullName}
            photo={(e as any).profilePhoto}
            size={36}
          />
          <div className="min-w-0">
            <div className="break-words font-medium text-foreground">
              {e.fullName}
            </div>
            <div className="break-all text-xs font-normal text-muted-foreground">
              {e.employeeNo
                ? t('emp.numberShort', { n: e.employeeNo })
                : e.userId}
              {/* phones: the position under the name (no column for it on the card) */}
              {e.position && <span className="md:hidden"> · {e.position}</span>}
            </div>
          </div>
        </div>
      )
    },
    {
      key: 'unit',
      header: t('empm.col.unit'),
      className: 'min-w-[7.5rem]',
      cell: (e) => {
        const l = unitLine(unitById, e.departmentId);
        return (
          <div className="min-w-0 break-words">
            <div className="text-foreground">
              {l.unit || e.departmentName || '—'}
            </div>
            {l.parent && (
              <div className="text-xs text-muted-foreground">{l.parent}</div>
            )}
          </div>
        );
      }
    },
    {
      key: 'position',
      header: t('empm.col.position'),
      phone: 'hide',
      cell: (e) => (
        <div className="min-w-0 break-words">
          <div>{e.position || '—'}</div>
          {/* below 1400px the Role column is folded in here */}
          {e.roleName && (
            <div className="text-xs text-muted-foreground min-[1400px]:hidden">
              {e.roleName}
            </div>
          )}
        </div>
      )
    },
    {
      key: 'role',
      header: t('empm.col.role'),
      wideOnly: true,
      cell: (e) => e.roleName || '—'
    },
    {
      key: 'signIn',
      header: t('empm.col.signIn'),
      phone: 'aside',
      className: 'min-w-[9.5rem]',
      cell: (e) => <SignInState e={e} nextClassName="max-md:hidden" />
    },
    {
      key: 'approvers',
      header: t('empm.col.approvers'),
      className: 'min-w-[10rem]',
      cell: (e) => <ApproverLines list={approversOf(e)} />
    }
  ];

  const nameFor = (label: string) => (e: Employee) =>
    t('empm.actFor', { action: label, name: e.fullName });
  const needsEmail = (e: Employee) => signInOf(e) === 'noEmail';
  const needsLogin = (e: Employee) => signInOf(e) === 'noLogin';
  const hasLogin = (e: Employee) => {
    const s = signInOf(e);
    return s === 'canSignIn' || s === 'tempPassword' || s === 'locked';
  };
  // the row's one button is its next sign-in step (or Edit); the rest wait under "⋯" / in the detail
  const primaryActions: RowAction<Employee>[] = [
    {
      label: t('empm.act.addEmail'),
      inline: 'outline',
      show: needsEmail,
      onPress: (e) => runAction(e, 'addEmail'),
      ariaLabel: nameFor(t('empm.act.addEmail'))
    },
    {
      label: t('empm.act.createLogin'),
      inline: 'solid',
      show: needsLogin,
      onPress: (e) => runAction(e, 'createLogin'),
      ariaLabel: nameFor(t('empm.act.createLogin'))
    }
  ];
  const employeeActions: RowAction<Employee>[] = narrow
    ? primaryActions
    : [
        ...primaryActions,
        {
          label: t('common.edit'),
          inline: 'outline',
          show: (e) => !needsEmail(e) && !needsLogin(e),
          onPress: (e) => runAction(e, 'edit'),
          ariaLabel: nameFor(t('common.edit'))
        },
        {
          label: t('common.edit'),
          show: (e) => needsEmail(e) || needsLogin(e),
          onPress: (e) => runAction(e, 'edit'),
          ariaLabel: nameFor(t('common.edit'))
        },
        {
          label: t('emp.actOrg'),
          show: (e) => e.activeStatus === 'Y',
          onPress: (e) => runAction(e, 'org')
        },
        {
          label: t('empm.act.newPassword'),
          show: hasLogin,
          onPress: (e) => runAction(e, 'newPassword')
        },
        {
          label: t('emp.actActivate'),
          show: (e) => e.activeStatus !== 'Y',
          onPress: (e) => runAction(e, 'activate')
        },
        // you cannot deactivate your own account
        {
          label: t('emp.actDeactivate'),
          danger: true,
          show: (e) => e.activeStatus === 'Y' && !(e as any).self,
          onPress: (e) => runAction(e, 'deactivate')
        }
      ];

  const sentOn = (d?: string) =>
    d
      ? formatDate(new Date(d), lang, {
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        })
      : '';
  const requestColumns: Column<SignupRequest>[] = [
    {
      key: 'name',
      header: t('empm.col.employee'),
      phone: 'title',
      cell: (r) => (
        <div className="flex min-w-0 items-center gap-3">
          <PersonAvatar name={r.flnm || r.userId} size={36} />
          <div className="min-w-0">
            <div className="break-words font-medium text-foreground">
              {r.flnm || r.userId}
            </div>
            <div className="break-all text-xs text-muted-foreground">
              {r.eml || r.userId}
            </div>
          </div>
        </div>
      )
    },
    {
      key: 'unit',
      header: t('empm.col.unit'),
      cell: (r) => r.dvsn_NM || '—'
    },
    {
      key: 'position',
      header: t('empm.col.position'),
      cell: (r) => r.jbcl_NM || '—'
    },
    {
      key: 'state',
      header: t('empm.col.signIn'),
      phone: 'aside',
      cell: (r) => (
        <div className="min-w-0">
          <Badge tone="info">{t('empm.state.pending')}</Badge>
          {r.createdAt && (
            <div className="mt-1 text-xs text-muted-foreground max-md:hidden">
              {t('empm.sent', { date: sentOn(r.createdAt) })}
            </div>
          )}
        </div>
      )
    }
  ];
  const requestActions: RowAction<SignupRequest>[] = [
    {
      label: t('empm.review'),
      inline: 'solid',
      onPress: () => setTab('accounts'),
      ariaLabel: (r) => t('empm.reviewFor', { name: r.flnm || r.userId })
    }
  ];

  const departmentColumns: Column<UnitNode>[] = [
    {
      key: 'name',
      header: t('empm.dept.unit'),
      phone: 'title',
      cell: (u) => (
        <div
          className="flex min-w-0 items-baseline gap-1.5"
          style={{ paddingLeft: `${Math.min(u.depth, 4) * 1.25}rem` }}
        >
          {u.depth > 0 && (
            <span aria-hidden className="text-muted-foreground">
              └
            </span>
          )}
          <span className="break-words font-medium text-foreground">
            {u.name}
          </span>
        </div>
      )
    },
    {
      key: 'type',
      header: t('empm.dept.type'),
      phone: 'aside',
      cell: (u) => (
        <Badge tone={u.type === 'TEAM' ? 'neutral' : 'brand'} nowrap>
          {t(`org.type.${u.type}`) || u.type}
        </Badge>
      )
    },
    {
      key: 'parent',
      header: t('empm.dept.parent'),
      cell: (u) =>
        u.parentId != null ? unitById.get(u.parentId)?.name || '—' : '—'
    },
    {
      key: 'code',
      header: t('empm.dept.code'),
      cell: (u) => <span className="break-all font-mono text-xs">{u.code}</span>
    },
    {
      key: 'people',
      header: t('empm.dept.people'),
      cell: (u) => (
        <span className="tabular-nums">
          {t('empm.dept.peopleN', { n: memberCount[u.id] || 0 })}
        </span>
      )
    }
  ];
  const deptOf = (u: UnitNode) => departments.find((d) => d.id === u.id)!;
  const departmentActions: RowAction<UnitNode>[] = [
    {
      label: t('empm.dept.viewPeople'),
      inline: 'outline',
      onPress: (u) => {
        setUnitFilter(String(u.id));
        setStatus('all');
        setTab('employees');
      },
      ariaLabel: (u) => t('empm.dept.viewPeopleFor', { name: u.name })
    },
    {
      label: t('common.edit'),
      onPress: (u) => openDept(deptOf(u)),
      ariaLabel: (u) => `${t('common.edit')}: ${u.name}`
    },
    {
      label: t('common.delete'),
      danger: true,
      onPress: (u) => removeDept(deptOf(u)),
      ariaLabel: (u) => `${t('common.delete')}: ${u.name}`
    }
  ];

  // ------------------------------------------------------------- filters

  const statusOptions = EMP_TABS.map((k) => ({
    key: k,
    label: t(`empm.tab.${k}`),
    count: counts[k]
  }));
  const unitSelect = (
    <NativeSelect
      aria-label={t('empm.unit')}
      value={unitFilter}
      onChange={(e) => setUnitFilter(e.target.value)}
      wrapperClassName="min-w-0 md:w-52"
    >
      <option value="">{t('empm.allUnits')}</option>
      {unitOptions(units)}
    </NativeSelect>
  );
  const roleSelect = (
    <NativeSelect
      aria-label={t('empm.role')}
      value={roleFilter}
      onChange={(e) => setRoleFilter(e.target.value)}
      wrapperClassName="min-w-0 md:w-40"
    >
      <option value="">{t('empm.allRoles')}</option>
      {roles.map((r) => (
        <option key={r.id} value={String(r.id)}>
          {r.name}
        </option>
      ))}
    </NativeSelect>
  );
  const positionSelect = (
    <NativeSelect
      aria-label={t('empm.position')}
      value={positionFilter}
      onChange={(e) => setPositionFilter(e.target.value)}
      wrapperClassName="min-w-0 md:w-48"
    >
      <option value="">{t('empm.allPositions')}</option>
      {positions.map((p) => (
        <option key={p} value={p}>
          {p}
        </option>
      ))}
    </NativeSelect>
  );
  const activeFilters =
    (unitFilter ? 1 : 0) + (roleFilter ? 1 : 0) + (positionFilter ? 1 : 0);
  const clearFilters = () => {
    setUnitFilter('');
    setRoleFilter('');
    setPositionFilter('');
    setQ('');
  };
  const searchPlaceholder = t('emp.searchPlaceholder');

  const emptyText =
    employees.length === 0
      ? t('empm.empty.none')
      : q.trim() || activeFilters
      ? t('empm.empty.filtered')
      : status === 'all'
      ? t('empm.empty.none')
      : t(`empm.empty.${status}`);
  const emptyAction =
    employees.length === 0 ? (
      <Button onClick={openAdd}>
        <Add size={18} color="currentColor" aria-hidden />
        {t('emp.addEmployee')}
      </Button>
    ) : q.trim() || activeFilters ? (
      <Button variant="secondary" onClick={clearFilters}>
        {t('empm.clearFilters')}
      </Button>
    ) : undefined;

  const pct = progress.total
    ? Math.round((progress.can / progress.total) * 100)
    : 0;

  return (
    <PageShell width="full">
      <PageHeader
        icon={<People size={22} variant="Bold" color="currentColor" />}
        title={t('nav.employees')}
        subtitle={company ? company.name : undefined}
        actions={
          activeTab === 'employees' ? (
            <Button onClick={openAdd}>
              <Add size={18} color="currentColor" aria-hidden />
              {t('emp.addEmployee')}
            </Button>
          ) : activeTab === 'departments' ? (
            <Button asChild variant="secondary">
              <a href="/admin/snp?tab=org&sub=structure">
                {t('emp.manageInOrg')}
              </a>
            </Button>
          ) : null
        }
      />

      <PlanNotice company={company} />

      <Tabs value={activeTab} onValueChange={setTab}>
        {tabs.length > 1 && (
          <TabsList
            variant="underline"
            aria-label={t('empxPeople.sections')}
            // phones: tabs wrap to a second line instead of scrolling out of view
            className="max-sm:flex-wrap max-sm:overflow-visible"
          >
            {tabs.map((x) => (
              <TabsTrigger
                key={x.key}
                value={x.key}
                count={x.key === 'accounts' ? signups.length : undefined}
                countLabel={
                  x.key === 'accounts'
                    ? t('nav.waiting', { n: signups.length })
                    : undefined
                }
              >
                {x.label}
              </TabsTrigger>
            ))}
          </TabsList>
        )}

        {(!access || access.employees) && (
          <TabsContent value="employees" className="space-y-4">
            {/* the roll-out and the company code */}
            <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
              <section
                aria-label={t('empm.progressBar')}
                className="rounded-2xl border border-border bg-background p-4"
              >
                {loading && employees.length === 0 ? (
                  <div className="h-[4.5rem] animate-pulse rounded-lg bg-gray-100 dark:bg-white/5" />
                ) : (
                  <>
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                      <p className="text-base font-semibold text-foreground">
                        {progress.missing === 0 && progress.total > 0
                          ? t('empm.progressAll')
                          : t('empm.progress', {
                              n: progress.can,
                              total: progress.total
                            })}
                      </p>
                      <span className="text-sm tabular-nums text-muted-foreground">
                        {pct}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={t('empm.progressBar')}
                      aria-valuemin={0}
                      aria-valuemax={progress.total}
                      aria-valuenow={progress.can}
                      className="mt-2 h-2 overflow-hidden rounded-full bg-gray-100 dark:bg-white/10"
                    >
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-[width] duration-500"
                        style={{
                          width: `${Math.max(pct, progress.can ? 1 : 0)}%`
                        }}
                      />
                    </div>
                    {progress.missing > 0 && (
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-sm text-secondary-fg max-sm:hidden">
                          {progress.missing === 1
                            ? t('empm.progressHintOne')
                            : t('empm.progressHint', { n: progress.missing })}
                        </p>
                        {status !== 'noLogin' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            className="shrink-0 max-sm:min-h-11"
                            onClick={() => setStatus('noLogin')}
                          >
                            {t('empm.showNoLogin')}
                          </Button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </section>

              {company?.code && (
                <section
                  aria-label={t('empm.code')}
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl border border-dashed border-border px-4 py-2 sm:flex-col sm:flex-nowrap sm:items-stretch sm:justify-center sm:gap-2 sm:py-3 lg:max-w-sm"
                >
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-xs text-muted-foreground">
                      {t('empm.code')}
                    </span>
                    <span className="break-all font-mono text-sm font-semibold text-foreground">
                      {company.code}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground max-sm:hidden">
                    {t('empm.codeHint')}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="-ml-2 max-sm:min-h-11"
                      onClick={() => copy(company.code, t('emp.codeCopied'))}
                    >
                      <Copy size={16} color="currentColor" aria-hidden />
                      {t('emp.copyCode')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="max-sm:min-h-11"
                      onClick={() => copy(inviteLink, t('emp.inviteCopied'))}
                    >
                      <Link21 size={16} color="currentColor" aria-hidden />
                      {t('emp.copyInvite')}
                    </Button>
                  </div>
                </section>
              )}
            </div>

            {/* 1. the main filter */}
            <StatusTabs
              label={t('empm.show')}
              options={statusOptions}
              value={status}
              onChange={setStatus}
            />

            {/* 2. one search box; the quiet filters inline on computers, in a Filters sheet on phones */}
            <div className="flex flex-wrap items-center gap-2">
              <SearchBox
                value={q}
                onChange={setQ}
                placeholder={searchPlaceholder}
                className="min-w-0 flex-1 md:min-w-[220px] md:max-w-sm"
              />
              <div className="hidden md:contents">
                {unitSelect}
                {roleSelect}
                {positionSelect}
                {activeFilters > 0 && (
                  <Button variant="ghost" size="sm" onClick={clearFilters}>
                    {t('empm.clearFilters')}
                  </Button>
                )}
              </div>
              <div className="md:hidden">
                <FilterSheet active={activeFilters}>
                  <FilterGroup label={t('empm.unit')}>
                    <div className="[&>div]:w-full">{unitSelect}</div>
                  </FilterGroup>
                  <FilterGroup label={t('empm.role')}>
                    <div className="[&>div]:w-full">{roleSelect}</div>
                  </FilterGroup>
                  <FilterGroup label={t('empm.position')}>
                    <div className="[&>div]:w-full">{positionSelect}</div>
                  </FilterGroup>
                </FilterSheet>
              </div>
            </div>

            {loadError && !loading ? (
              <ErrorState message={loadError} onRetry={() => load()} />
            ) : status === 'pending' ? (
              <div className="space-y-3">
                {pendingRequests.length > 0 && (
                  <Banner tone="info">{t('empm.pendingNote')}</Banner>
                )}
                <ResponsiveList
                  rows={pendingRequests}
                  columns={requestColumns}
                  rowKey={(r) => r.userId}
                  loading={false}
                  empty={t('empm.empty.pending')}
                  actions={requestActions}
                  pageSize={50}
                />
                {visible.length > 0 && (
                  <ResponsiveList
                    rows={visible}
                    columns={employeeColumns}
                    rowKey={(e) => e.id}
                    empty=""
                    onOpen={setDetail}
                    openLabel={t('empm.act.details')}
                    actions={employeeActions}
                  />
                )}
              </div>
            ) : (
              <ResponsiveList
                rows={visible}
                columns={employeeColumns}
                rowKey={(e) => e.id}
                loading={loading && employees.length === 0}
                empty={emptyText}
                emptyHint={
                  employees.length === 0 ? t('empm.empty.noneHint') : undefined
                }
                emptyIcon={
                  employees.length === 0 ? (
                    <People size={36} color="currentColor" />
                  ) : undefined
                }
                emptyAction={emptyAction}
                onOpen={setDetail}
                openLabel={t('empm.act.details')}
                actions={employeeActions}
                onRowKey={
                  narrow
                    ? undefined
                    : (key, e) => {
                        if (key === 'e') runAction(e, 'edit');
                      }
                }
                pageSize={50}
              />
            )}
          </TabsContent>
        )}

        {(!access || access.employees) && (
          <TabsContent value="departments" className="space-y-4">
            <Banner
              tone="info"
              action={
                <Button asChild size="sm" variant="secondary">
                  <a href="/admin/snp?tab=org&sub=structure">
                    {t('empxPeople.openOrg')}
                  </a>
                </Button>
              }
            >
              {t('empm.dept.note')}
            </Banner>
            {loadError && !loading ? (
              <ErrorState message={loadError} onRetry={() => load()} />
            ) : (
              <ResponsiveList
                rows={units}
                columns={departmentColumns}
                rowKey={(u) => u.id}
                loading={loading && departments.length === 0}
                empty={t('emp.noDepartments')}
                actions={departmentActions}
                pageSize={100}
              />
            )}
          </TabsContent>
        )}

        {(!access || access.accounts) && (
          <TabsContent value="accounts">
            {access?.accounts !== false && activeTab === 'accounts' && (
              <UserAccountsPanel />
            )}
          </TabsContent>
        )}
      </Tabs>

      <EmployeeFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        units={units}
        roles={roles}
        positions={positions}
        defaultUnitId={unitFilter}
        onSaved={() => load(true)}
      />

      <EmployeeDetail
        person={detail}
        units={unitById}
        approvers={detail ? approversOf(detail) : undefined}
        onClose={() => setDetail(null)}
        onAction={fromDetail}
      />

      <AddEmailDialog
        person={emailFor}
        onClose={() => setEmailFor(null)}
        onSaved={() => load(true)}
      />

      {/* Add / edit department */}
      <Modal
        isOpen={isDeptOpen}
        onOpenChange={setDeptOpen}
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>
                {deptEditing ? t('emp.editDepartment') : t('emp.addDepartment')}
              </ModalHeader>
              <ModalBody>
                <Input
                  isRequired
                  label={t('emp.name')}
                  value={deptForm.name}
                  onChange={(e) =>
                    setDeptForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
                <Input
                  label={t('emp.code')}
                  description={t('emp.codeHint')}
                  value={deptForm.departmentCode}
                  onChange={(e) =>
                    setDeptForm((f) => ({
                      ...f,
                      departmentCode: e.target.value.toUpperCase()
                    }))
                  }
                />
              </ModalBody>
              <ModalFooter className="flex-col-reverse gap-2 sm:flex-row">
                <Button variant="secondary" onClick={onClose}>
                  {t('common.cancel')}
                </Button>
                <Button
                  disabled={!deptForm.name.trim()}
                  loading={saving}
                  onClick={saveDept}
                >
                  {t('common.save')}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
      {orgData && (
        <AssignmentDialog
          userId={orgFor}
          onClose={() => {
            setOrgFor(null);
            setOrgData(null); // reload units and people next time
          }}
          units={orgData.units}
          people={orgData.people}
          onSaved={() => load(true)}
        />
      )}
    </PageShell>
  );
}

/** Tells HR when the free trial is ending or the plan's employee limit is (nearly) reached. */
function PlanNotice({
  company
}: {
  company: {
    plan?: string | null;
    employeeLimit?: number | null;
    trialEndsAt?: string | null;
    activeEmployeeCount?: number;
  } | null;
}) {
  const { t, lang } = useI18n();
  if (!company) return null;
  const lines: { text: string; urgent: boolean }[] = [];
  if (company.plan === 'TRIAL' && company.trialEndsAt) {
    const end = new Date(company.trialEndsAt.slice(0, 10) + 'T00:00:00');
    const today = new Date(new Date().toDateString());
    const days = Math.round((end.getTime() - today.getTime()) / 86400000);
    const date = formatDate(end, lang, {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
    if (days < 0)
      lines.push({
        text: t('plat.planNotice.trialOver', { date }),
        urgent: true
      });
    else if (days <= 14)
      lines.push({
        text: t('plat.planNotice.trialDays', { n: days, date }),
        urgent: days <= 3
      });
  }
  const max = company.employeeLimit;
  const n = company.activeEmployeeCount ?? 0;
  if (max) {
    if (n >= max)
      lines.push({ text: t('plat.planNotice.atLimit', { max }), urgent: true });
    else if (n >= max * 0.9)
      lines.push({
        text: t('plat.planNotice.nearLimit', { n, max }),
        urgent: false
      });
  }
  if (lines.length === 0) return null;
  const urgent = lines.some((l) => l.urgent);
  return (
    <Banner tone={urgent ? 'danger' : 'warning'}>
      <div className="space-y-1">
        {lines.map((l) => (
          <p key={l.text}>{l.text}</p>
        ))}
      </div>
    </Banner>
  );
}
