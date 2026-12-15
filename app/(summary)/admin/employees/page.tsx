'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Tabs,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger
} from '@nextui-org/react';
import { ListSkeleton } from '@/components/ui/skeletons';
import toast from 'react-hot-toast';
import {
  Add,
  Copy,
  Edit2,
  More,
  People,
  SearchNormal1,
  Trash
} from 'iconsax-react';
import PageHeader, { StatusPill } from '@/components/management/PageHeader';
import UserAccountsPanel from '@/features/employees/components/UserAccountsPanel';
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
import { notifyTemporaryPassword } from '@/lib/api/ihttp';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';
import {
  CompanyRole,
  Department,
  Employee,
  activateEmployee,
  createDepartment,
  createEmployee,
  createEmployeeLogin,
  deactivateEmployee,
  deleteDepartment,
  errorMessage,
  getMyAccess,
  getMyCompany,
  listDepartments,
  listEmployees,
  listRoles,
  updateDepartment,
  updateEmployee
} from '@/features/employees/api/management';

type EmployeeForm = {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  employeeNo: string;
  position: string;
  departmentId: string;
  roleId: string;
  gender: string;
  dateOfBirth: string;
  hiredDate: string;
};

const EMPTY_FORM: EmployeeForm = {
  userId: '',
  fullName: '',
  email: '',
  phone: '',
  employeeNo: '',
  position: '',
  departmentId: '',
  roleId: '',
  gender: '',
  dateOfBirth: '',
  hiredDate: ''
};

/** Employee management: employee records, departments and the company code for sign-up. */
export default function EmployeesPage() {
  const { t } = useI18n();
  const params = useSearchParams();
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
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('Y');
  const [deptFilter, setDeptFilter] = useState('');

  // employee modal
  const [editing, setEditing] = useState<Employee | null>(null);
  const [isFormOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<EmployeeForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // department modal
  const [deptEditing, setDeptEditing] = useState<Department | null>(null);
  const [isDeptOpen, setDeptOpen] = useState(false);
  const [deptForm, setDeptForm] = useState({ name: '', departmentCode: '' });

  const load = useCallback(async () => {
    setLoading(true);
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
      toast.error(errorMessage(e, t('emp.loadFailed')));
    } finally {
      setLoading(false);
    }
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

  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return employees.filter(
      (e) =>
        (!statusFilter || e.activeStatus === statusFilter) &&
        (!deptFilter || String(e.departmentId) === deptFilter) &&
        (!s ||
          [e.fullName, e.userId, e.email, e.employeeNo, e.position]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(s)))
    );
  }, [employees, q, statusFilter, deptFilter]);

  const memberCount = useMemo(() => {
    const m: Record<number, number> = {};
    employees.forEach((e) => {
      if (e.departmentId) m[e.departmentId] = (m[e.departmentId] || 0) + 1;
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
    const employeeRole = roles.find((r) => r.system && r.baseRole === 'USER');
    setForm({
      ...EMPTY_FORM,
      departmentId: departments[0] ? String(departments[0].id) : '',
      roleId: employeeRole ? String(employeeRole.id) : ''
    });
    setFormOpen(true);
  };

  const openEdit = (e: Employee) => {
    setEditing(e);
    setForm({
      userId: e.userId || '',
      fullName: e.fullName || '',
      email: e.email || '',
      phone: e.phone || '',
      employeeNo: e.employeeNo || '',
      position: e.position || '',
      departmentId: e.departmentId ? String(e.departmentId) : '',
      roleId: e.roleId ? String(e.roleId) : '',
      gender: e.gender || '',
      dateOfBirth: e.dateOfBirth || '',
      hiredDate: e.hiredDate || ''
    });
    setFormOpen(true);
  };

  const saveEmployee = async () => {
    setSaving(true);
    const body: Record<string, any> = {
      fullName: form.fullName,
      email: form.email,
      phone: form.phone,
      employeeNo: form.employeeNo,
      position: form.position,
      departmentId: form.departmentId,
      roleId: form.roleId,
      gender: form.gender,
      dateOfBirth: form.dateOfBirth,
      hiredDate: form.hiredDate
    };
    try {
      if (editing) {
        await updateEmployee(editing.id, body);
        toast.success(t('emp.updated'));
      } else {
        const res = await createEmployee({ ...body, userId: form.userId });
        notifyTemporaryPassword(res.data.payload.login, form.fullName);
      }
      setFormOpen(false);
      load();
    } catch (e) {
      toast.error(errorMessage(e, t('emp.saveFailed')));
    } finally {
      setSaving(false);
    }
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

  const runAction = async (e: Employee, action: string) => {
    try {
      if (action === 'edit') return openEdit(e);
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
      if (action === 'login') {
        if (
          !(await confirmAction(
            t('emp.sendPasswordConfirm', { name: e.fullName })
          ))
        )
          return;
        const res = await createEmployeeLogin(e.id);
        notifyTemporaryPassword(res.data.payload, e.fullName);
      }
      load();
    } catch (err) {
      toast.error(errorMessage(err));
    }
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
      load();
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
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const set =
    (k: keyof EmployeeForm) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));

  const formValid =
    !!form.fullName.trim() &&
    !!form.email.trim() &&
    !!form.departmentId &&
    !!form.roleId &&
    (editing || !!form.userId.trim());

  const actionsMenu = (e: (typeof visible)[number]) => (
    <Dropdown>
      <DropdownTrigger>
        <Button
          isIconOnly
          size="sm"
          variant="light"
          aria-label={t('common.actions')}
        >
          <More size="18" color="#6B7280" />
        </Button>
      </DropdownTrigger>
      <DropdownMenu
        aria-label={t('emp.employeeActions')}
        items={
          e.activeStatus === 'Y'
            ? [
                { key: 'edit', label: t('common.edit') },
                {
                  key: 'org',
                  label: t('emp.actOrg')
                },
                {
                  key: 'login',
                  label: t('emp.actLogin')
                },
                // you cannot deactivate your own account
                ...((e as any).self
                  ? []
                  : [
                      {
                        key: 'deactivate',
                        label: t('emp.actDeactivate')
                      }
                    ])
              ]
            : [
                { key: 'edit', label: t('common.edit') },
                {
                  key: 'activate',
                  label: t('emp.actActivate')
                }
              ]
        }
        onAction={(k) => runAction(e, String(k))}
      >
        {(item) => (
          <DropdownItem
            key={item.key}
            color={item.key === 'deactivate' ? 'danger' : 'default'}
            className={item.key === 'deactivate' ? 'text-danger' : ''}
          >
            {item.label}
          </DropdownItem>
        )}
      </DropdownMenu>
    </Dropdown>
  );

  return (
    <div className="h-full overflow-y-auto px-5 py-5">
      <PageHeader
        icon={<People size="24" variant="Bold" color="#596AF4" />}
        title={t('nav.employees')}
        subtitle={company ? company.name : undefined}
        actions={
          tab === 'employees' ? (
            <Button
              color="primary"
              className="bg-[#596AF4] text-white"
              startContent={<Add size="18" color="currentColor" />}
              onPress={openAdd}
            >
              {t('emp.addEmployee')}
            </Button>
          ) : (
            <Button
              as="a"
              href="/admin/snp?tab=org&sub=structure"
              className="bg-[#596AF4] text-white"
            >
              {t('emp.manageInOrg')}
            </Button>
          )
        }
      />

      <PlanNotice company={company} />

      {company?.code && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-blue-200 bg-[#F5F9FF] px-4 py-3 text-sm dark:border-gray-700 dark:bg-gray-900">
          <span className="text-gray-600 dark:text-gray-300">
            {t('emp.joinWithCode')}
          </span>
          <span className="font-mono text-base font-bold tracking-wider text-blue-700 dark:text-indigo-300">
            {company.code}
          </span>
          <Button
            size="sm"
            variant="flat"
            startContent={<Copy size="14" color="#596AF4" />}
            onPress={() => copy(company.code, t('emp.codeCopied'))}
          >
            {t('emp.copyCode')}
          </Button>
          <Button
            size="sm"
            variant="flat"
            startContent={<Copy size="14" color="#596AF4" />}
            onPress={() => copy(inviteLink, t('emp.inviteCopied'))}
          >
            {t('emp.copyInvite')}
          </Button>
        </div>
      )}

      <Tabs
        selectedKey={tab}
        onSelectionChange={(k) => setTab(String(k))}
        variant="underlined"
        color="primary"
        // phones: the tabs wrap to a second line instead of being cut off
        classNames={{
          tabList: 'flex-wrap gap-x-2 gap-y-1 sm:flex-nowrap',
          tab: 'w-auto'
        }}
        disabledKeys={[
          ...(access && !access.employees ? ['employees', 'departments'] : []),
          ...(access && !access.accounts ? ['accounts'] : [])
        ]}
      >
        <Tab
          key="employees"
          title={t('emp.tabEmployees', { n: employees.length })}
        >
          <div className="mb-4 flex flex-wrap gap-3">
            <Input
              className="w-full sm:max-w-xs"
              size="sm"
              placeholder={t('emp.searchPlaceholder')}
              startContent={<SearchNormal1 size="16" color="#9CA3AF" />}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <Select
              className="min-w-0 flex-1 sm:max-w-[180px] sm:flex-none"
              size="sm"
              aria-label={t('emp.status')}
              selectedKeys={[statusFilter || 'ALL']}
              onChange={(e) =>
                setStatusFilter(e.target.value === 'ALL' ? '' : e.target.value)
              }
            >
              <SelectItem key="Y">{t('emp.active')}</SelectItem>
              <SelectItem key="N">{t('emp.deactivatedFilter')}</SelectItem>
              <SelectItem key="ALL">{t('emp.all')}</SelectItem>
            </Select>
            <Select
              className="min-w-0 flex-1 sm:max-w-[220px] sm:flex-none"
              size="sm"
              aria-label={t('emp.department')}
              placeholder={t('emp.allDepartments')}
              selectedKeys={deptFilter ? [deptFilter] : []}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              {departments.map((d) => (
                <SelectItem key={String(d.id)}>{d.name}</SelectItem>
              ))}
            </Select>
          </div>
          {/* Phones: one card per person instead of a seven-column table */}
          <ul
            className="space-y-2 md:hidden"
            aria-label={t('emp.employeesTable')}
          >
            {loading && visible.length === 0 ? (
              <li>
                <ListSkeleton rows={5} />
              </li>
            ) : visible.length === 0 ? (
              <li className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                {t('emp.noMatch')}
              </li>
            ) : (
              visible.map((e) => (
                <li
                  key={e.id}
                  className={`flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-3 dark:border-gray-800 dark:bg-gray-900 ${
                    e.activeStatus === 'N' ? 'opacity-60' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium text-gray-900 dark:text-white">
                        {e.fullName}
                      </span>
                      <StatusPill
                        status={
                          e.activeStatus === 'N' ? 'DISABLED' : e.loginStatus
                        }
                      />
                    </div>
                    <div className="truncate text-xs text-gray-500 dark:text-gray-400">
                      {e.email || e.userId}
                    </div>
                    <div className="mt-1.5 text-xs text-gray-600 dark:text-gray-300">
                      {[e.position, e.departmentName]
                        .filter(Boolean)
                        .join(' · ') || '-'}
                    </div>
                    <div className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                      {[
                        e.userId,
                        e.employeeNo
                          ? t('emp.numberShort', { n: e.employeeNo })
                          : null,
                        e.roleName
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                  {actionsMenu(e)}
                </li>
              ))
            )}
          </ul>
          <div className="hidden md:block">
            {loading && visible.length === 0 ? (
              <ListSkeleton rows={6} columns={7} />
            ) : (
              <Table
                aria-label={t('emp.employeesTable')}
                removeWrapper
                isStriped
              >
                <TableHeader>
                  <TableColumn>{t('emp.col.name')}</TableColumn>
                  <TableColumn>{t('emp.col.id')}</TableColumn>
                  <TableColumn>{t('emp.col.department')}</TableColumn>
                  <TableColumn>{t('emp.col.position')}</TableColumn>
                  <TableColumn>{t('emp.col.role')}</TableColumn>
                  <TableColumn>{t('emp.col.login')}</TableColumn>
                  <TableColumn align="end"> </TableColumn>
                </TableHeader>
                <TableBody
                  isLoading={loading}
                  emptyContent={loading ? ' ' : t('emp.noMatch')}
                >
                  {visible.map((e) => (
                    <TableRow
                      key={e.id}
                      className={e.activeStatus === 'N' ? 'opacity-60' : ''}
                    >
                      <TableCell>
                        <div className="font-medium">{e.fullName}</div>
                        <div className="text-xs text-gray-500">{e.email}</div>
                      </TableCell>
                      <TableCell>
                        <div>{e.userId}</div>
                        {e.employeeNo && (
                          <div className="text-xs text-gray-500">
                            {t('emp.numberShort', { n: e.employeeNo })}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>{e.departmentName || '-'}</TableCell>
                      <TableCell>{e.position || '-'}</TableCell>
                      <TableCell>{e.roleName || '-'}</TableCell>
                      <TableCell>
                        <StatusPill
                          status={
                            e.activeStatus === 'N' ? 'DISABLED' : e.loginStatus
                          }
                        />
                      </TableCell>
                      <TableCell>{actionsMenu(e)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        </Tab>

        <Tab
          key="departments"
          title={t('emp.tabDepartments', { n: departments.length })}
        >
          <div className="mb-3 rounded-xl border border-blue-100 bg-[#F5F9FF] px-4 py-3 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-900">
            {t('emp.deptMovedBefore')}{' '}
            <a
              href="/admin/snp?tab=org&sub=structure"
              className="font-medium text-[#596AF4] hover:underline"
            >
              {t('nav.organization')}
            </a>
            {t('emp.deptMovedAfter')}
          </div>
          {loading && departments.length === 0 ? (
            <ListSkeleton rows={5} columns={4} />
          ) : (
            <Table
              aria-label={t('emp.departmentsTable')}
              removeWrapper
              isStriped
            >
              <TableHeader>
                <TableColumn>{t('emp.col.name')}</TableColumn>
                <TableColumn>{t('emp.col.code')}</TableColumn>
                <TableColumn>{t('emp.col.employees')}</TableColumn>
                <TableColumn align="end"> </TableColumn>
              </TableHeader>
              <TableBody
                isLoading={loading}
                emptyContent={loading ? ' ' : t('emp.noDepartments')}
              >
                {departments.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell className="font-medium">{d.name}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {d.departmentCode}
                    </TableCell>
                    <TableCell>{memberCount[d.id] || 0}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          isIconOnly
                          size="sm"
                          variant="light"
                          aria-label={t('common.edit')}
                          onPress={() => openDept(d)}
                        >
                          <Edit2 size="16" color="#596AF4" />
                        </Button>
                        <Button
                          isIconOnly
                          size="sm"
                          variant="light"
                          aria-label={t('common.delete')}
                          onPress={() => removeDept(d)}
                        >
                          <Trash size="16" color="#DC2626" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Tab>
        <Tab key="accounts" title={t('emp.tabAccounts')}>
          {access?.accounts !== false && tab === 'accounts' && (
            <UserAccountsPanel />
          )}
        </Tab>
      </Tabs>

      {/* Add / edit employee */}
      <Modal
        isOpen={isFormOpen}
        onOpenChange={setFormOpen}
        size="2xl"
        scrollBehavior="inside"
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>
                {editing
                  ? t('emp.editTitle', { name: editing.fullName })
                  : t('emp.addEmployee')}
              </ModalHeader>
              <ModalBody>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    isRequired
                    label={t('emp.loginId')}
                    value={form.userId}
                    onChange={set('userId')}
                    isDisabled={!!editing}
                    description={editing ? undefined : t('emp.loginIdHint')}
                  />
                  <Input
                    isRequired
                    label={t('emp.fullName')}
                    value={form.fullName}
                    onChange={set('fullName')}
                  />
                  <Input
                    isRequired
                    type="email"
                    label={t('emp.email')}
                    value={form.email}
                    onChange={set('email')}
                    description={editing ? undefined : t('emp.emailHint')}
                  />
                  <Input
                    type="tel"
                    inputMode="tel"
                    label={t('emp.phone')}
                    placeholder="+855 12 345 678"
                    value={form.phone}
                    // digits and phone punctuation only
                    onValueChange={(v) =>
                      setForm((f) => ({
                        ...f,
                        phone: v.replace(/[^\d+\-\s()]/g, '')
                      }))
                    }
                  />
                  <Select
                    isRequired
                    label={t('emp.department')}
                    selectedKeys={form.departmentId ? [form.departmentId] : []}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, departmentId: e.target.value }))
                    }
                  >
                    {departments.map((d) => (
                      <SelectItem key={String(d.id)}>{d.name}</SelectItem>
                    ))}
                  </Select>
                  <Select
                    isRequired
                    label={t('emp.role')}
                    selectedKeys={form.roleId ? [form.roleId] : []}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, roleId: e.target.value }))
                    }
                  >
                    {roles.map((r) => (
                      <SelectItem key={String(r.id)}>{r.name}</SelectItem>
                    ))}
                  </Select>
                  <Input
                    label={t('emp.position')}
                    value={form.position}
                    onChange={set('position')}
                  />
                  <Input
                    label={t('emp.employeeNo')}
                    value={form.employeeNo}
                    onChange={set('employeeNo')}
                  />
                  <Select
                    label={t('emp.gender')}
                    selectedKeys={form.gender ? [form.gender] : []}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, gender: e.target.value }))
                    }
                  >
                    <SelectItem key="Male">{t('emp.male')}</SelectItem>
                    <SelectItem key="Female">{t('emp.female')}</SelectItem>
                    <SelectItem key="Other">{t('emp.other')}</SelectItem>
                  </Select>
                  <Input
                    type="date"
                    label={t('emp.hiredDate')}
                    placeholder=" "
                    value={form.hiredDate}
                    onChange={set('hiredDate')}
                  />
                  <Input
                    type="date"
                    label={t('emp.dateOfBirth')}
                    placeholder=" "
                    value={form.dateOfBirth}
                    onChange={set('dateOfBirth')}
                  />
                </div>
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose}>
                  {t('common.cancel')}
                </Button>
                <Button
                  color="primary"
                  isDisabled={!formValid}
                  isLoading={saving}
                  onPress={saveEmployee}
                >
                  {editing ? t('common.save') : t('emp.addAndEmail')}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* Add / edit department */}
      <Modal isOpen={isDeptOpen} onOpenChange={setDeptOpen}>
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
              <ModalFooter>
                <Button variant="light" onPress={onClose}>
                  {t('common.cancel')}
                </Button>
                <Button
                  color="primary"
                  isDisabled={!deptForm.name.trim()}
                  isLoading={saving}
                  onPress={saveDept}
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
          onSaved={load}
        />
      )}
    </div>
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
    <div
      role="status"
      className={`mb-4 space-y-1 rounded-xl px-4 py-3 text-sm ${
        urgent
          ? 'bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-300'
          : 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
      }`}
    >
      {lines.map((l) => (
        <p key={l.text}>{l.text}</p>
      ))}
    </div>
  );
}
