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
  DropdownTrigger,
  Spinner
} from '@nextui-org/react';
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
import UserAccountsPanel from '@/components/ums/UserAccountsPanel';
import { useSearchParams } from 'next/navigation';
import AssignmentDialog from '@/components/org/AssignmentDialog';
import {
  data as payloadOf,
  OrgTree,
  orgPeople,
  orgTree,
  OrgUnit,
  Person
} from '@/backend/org';
import { notifyTemporaryPassword } from '@/backend/ihttp';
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
} from '@/backend/management';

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
  const params = useSearchParams();
  const [tab, setTab] = useState<string>(params.get('tab') || 'employees');
  // the Accounts tab (sign-up requests, approvals, locked accounts) was the User Management page
  const [access, setAccess] = useState<{
    employees: boolean;
    accounts: boolean;
  } | null>(null);
  const [company, setCompany] = useState<{ name: string; code: string } | null>(
    null
  );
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
      toast.error(errorMessage(e, 'Could not load employees.'));
    } finally {
      setLoading(false);
    }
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

  const copy = (text: string, what: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => toast.success(`${what} copied`))
      .catch(() => toast.error('Could not copy'));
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
        toast.success('Employee updated');
      } else {
        const res = await createEmployee({ ...body, userId: form.userId });
        notifyTemporaryPassword(res.data.payload.login, form.fullName);
      }
      setFormOpen(false);
      load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save the employee.'));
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
        const [t, p] = await Promise.all([orgTree(), orgPeople()]);
        setOrgData({
          units: payloadOf<OrgTree>(t).units,
          people: payloadOf<Person[]>(p) || []
        });
      }
      setOrgFor(id);
    } catch (err) {
      toast.error(errorMessage(err, 'Could not open the assignment.'));
    }
  };

  const runAction = async (e: Employee, action: string) => {
    try {
      if (action === 'edit') return openEdit(e);
      if (action === 'org') return openAssignment(e.id);
      if (action === 'deactivate') {
        if (
          !(await confirmAction(
            `Deactivate ${e.fullName}? They will no longer be able to sign in.`
          ))
        )
          return;
        await deactivateEmployee(e.id);
        toast.success(`${e.fullName} deactivated`);
      }
      if (action === 'activate') {
        await activateEmployee(e.id);
        toast.success(`${e.fullName} reactivated`);
      }
      if (action === 'login') {
        if (
          !(await confirmAction(
            `Send ${e.fullName} a new temporary password by email?`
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
        toast.success('Department updated');
      } else {
        await createDepartment(deptForm);
        toast.success('Department created');
      }
      setDeptOpen(false);
      load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save the department.'));
    } finally {
      setSaving(false);
    }
  };

  const removeDept = async (d: Department) => {
    if (!(await confirmAction(`Delete department "${d.name}"?`))) return;
    try {
      await deleteDepartment(d.id);
      toast.success('Department deleted');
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

  return (
    <div className="h-full overflow-y-auto px-5 py-5">
      <PageHeader
        icon={<People size="24" variant="Bold" color="#596AF4" />}
        title="Employee Management"
        subtitle={company ? company.name : undefined}
        actions={
          tab === 'employees' ? (
            <Button
              color="primary"
              className="bg-[#596AF4] text-white"
              startContent={<Add size="18" color="currentColor" />}
              onPress={openAdd}
            >
              Add employee
            </Button>
          ) : (
            <Button
              as="a"
              href="/admin/snp?tab=org&sub=structure"
              color="primary"
            >
              Manage in Organization
            </Button>
          )
        }
      />

      {company?.code && (
        <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-blue-200 bg-[#F5F9FF] px-4 py-3 text-sm dark:border-gray-700 dark:bg-gray-900">
          <span className="text-gray-600 dark:text-gray-300">
            Employees join with company code
          </span>
          <span className="font-mono text-base font-bold tracking-wider text-blue-700">
            {company.code}
          </span>
          <Button
            size="sm"
            variant="flat"
            startContent={<Copy size="14" color="#596AF4" />}
            onPress={() => copy(company.code, 'Company code')}
          >
            Copy code
          </Button>
          <Button
            size="sm"
            variant="flat"
            startContent={<Copy size="14" color="#596AF4" />}
            onPress={() => copy(inviteLink, 'Invite link')}
          >
            Copy invite link
          </Button>
        </div>
      )}

      <Tabs
        selectedKey={tab}
        onSelectionChange={(k) => setTab(String(k))}
        variant="underlined"
        color="primary"
        disabledKeys={[
          ...(access && !access.employees ? ['employees', 'departments'] : []),
          ...(access && !access.accounts ? ['accounts'] : [])
        ]}
      >
        <Tab key="employees" title={`Employees (${employees.length})`}>
          <div className="mb-4 flex flex-wrap gap-3">
            <Input
              className="max-w-xs"
              size="sm"
              placeholder="Search name, ID, email, number"
              startContent={<SearchNormal1 size="16" color="#9CA3AF" />}
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <Select
              className="max-w-[180px]"
              size="sm"
              aria-label="Status"
              selectedKeys={[statusFilter || 'ALL']}
              onChange={(e) =>
                setStatusFilter(e.target.value === 'ALL' ? '' : e.target.value)
              }
            >
              <SelectItem key="Y">Active</SelectItem>
              <SelectItem key="N">Deactivated</SelectItem>
              <SelectItem key="ALL">All</SelectItem>
            </Select>
            <Select
              className="max-w-[220px]"
              size="sm"
              aria-label="Department"
              placeholder="All departments"
              selectedKeys={deptFilter ? [deptFilter] : []}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              {departments.map((d) => (
                <SelectItem key={String(d.id)}>{d.name}</SelectItem>
              ))}
            </Select>
          </div>
          <Table aria-label="Employees" removeWrapper isStriped>
            <TableHeader>
              <TableColumn>NAME</TableColumn>
              <TableColumn>ID</TableColumn>
              <TableColumn>DEPARTMENT</TableColumn>
              <TableColumn>POSITION</TableColumn>
              <TableColumn>ROLE</TableColumn>
              <TableColumn>LOGIN</TableColumn>
              <TableColumn align="end"> </TableColumn>
            </TableHeader>
            <TableBody
              isLoading={loading}
              loadingContent={<Spinner />}
              emptyContent={loading ? ' ' : 'No employees match.'}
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
                        No. {e.employeeNo}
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
                  <TableCell>
                    <Dropdown>
                      <DropdownTrigger>
                        <Button
                          isIconOnly
                          size="sm"
                          variant="light"
                          aria-label="Actions"
                        >
                          <More size="18" color="#6B7280" />
                        </Button>
                      </DropdownTrigger>
                      <DropdownMenu
                        aria-label="Employee actions"
                        items={
                          e.activeStatus === 'Y'
                            ? [
                                { key: 'edit', label: 'Edit' },
                                {
                                  key: 'org',
                                  label: 'Transfer / promote / history'
                                },
                                {
                                  key: 'login',
                                  label: 'Send temporary password'
                                },
                                // you cannot deactivate your own account
                                ...((e as any).self
                                  ? []
                                  : [
                                      { key: 'deactivate', label: 'Deactivate' }
                                    ])
                              ]
                            : [
                                { key: 'edit', label: 'Edit' },
                                { key: 'activate', label: 'Reactivate' }
                              ]
                        }
                        onAction={(k) => runAction(e, String(k))}
                      >
                        {(item) => (
                          <DropdownItem
                            key={item.key}
                            color={
                              item.key === 'deactivate' ? 'danger' : 'default'
                            }
                            className={
                              item.key === 'deactivate' ? 'text-danger' : ''
                            }
                          >
                            {item.label}
                          </DropdownItem>
                        )}
                      </DropdownMenu>
                    </Dropdown>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Tab>

        <Tab key="departments" title={`Departments (${departments.length})`}>
          <div className="mb-3 rounded-xl border border-blue-100 bg-[#F5F9FF] px-4 py-3 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-900">
            Departments, teams and branches now live in{' '}
            <a
              href="/admin/snp?tab=org&sub=structure"
              className="font-medium text-[#596AF4] hover:underline"
            >
              Organization
            </a>
            , where you can nest them, drag them around, choose heads and drag
            people in.
          </div>
          <Table aria-label="Departments" removeWrapper isStriped>
            <TableHeader>
              <TableColumn>NAME</TableColumn>
              <TableColumn>CODE</TableColumn>
              <TableColumn>EMPLOYEES</TableColumn>
              <TableColumn align="end"> </TableColumn>
            </TableHeader>
            <TableBody
              isLoading={loading}
              loadingContent={<Spinner />}
              emptyContent={loading ? ' ' : 'No departments yet.'}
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
                        aria-label="Edit"
                        onPress={() => openDept(d)}
                      >
                        <Edit2 size="16" color="#596AF4" />
                      </Button>
                      <Button
                        isIconOnly
                        size="sm"
                        variant="light"
                        aria-label="Delete"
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
        </Tab>
        <Tab key="accounts" title="Accounts & sign-up requests">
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
                {editing ? `Edit ${editing.fullName}` : 'Add employee'}
              </ModalHeader>
              <ModalBody>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    isRequired
                    label="Login ID"
                    value={form.userId}
                    onChange={set('userId')}
                    isDisabled={!!editing}
                    description={editing ? undefined : 'Used to sign in'}
                  />
                  <Input
                    isRequired
                    label="Full name"
                    value={form.fullName}
                    onChange={set('fullName')}
                  />
                  <Input
                    isRequired
                    type="email"
                    label="Email"
                    value={form.email}
                    onChange={set('email')}
                    description={
                      editing
                        ? undefined
                        : 'The temporary password is sent here'
                    }
                  />
                  <Input
                    type="tel"
                    inputMode="tel"
                    label="Phone"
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
                    label="Department"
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
                    label="Role"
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
                    label="Position"
                    value={form.position}
                    onChange={set('position')}
                  />
                  <Input
                    label="Employee number"
                    value={form.employeeNo}
                    onChange={set('employeeNo')}
                  />
                  <Select
                    label="Gender"
                    selectedKeys={form.gender ? [form.gender] : []}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, gender: e.target.value }))
                    }
                  >
                    <SelectItem key="Male">Male</SelectItem>
                    <SelectItem key="Female">Female</SelectItem>
                    <SelectItem key="Other">Other</SelectItem>
                  </Select>
                  <Input
                    type="date"
                    label="Hired date"
                    placeholder=" "
                    value={form.hiredDate}
                    onChange={set('hiredDate')}
                  />
                  <Input
                    type="date"
                    label="Date of birth"
                    placeholder=" "
                    value={form.dateOfBirth}
                    onChange={set('dateOfBirth')}
                  />
                </div>
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose}>
                  Cancel
                </Button>
                <Button
                  color="primary"
                  isDisabled={!formValid}
                  isLoading={saving}
                  onPress={saveEmployee}
                >
                  {editing ? 'Save' : 'Add and email password'}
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
                {deptEditing ? 'Edit department' : 'Add department'}
              </ModalHeader>
              <ModalBody>
                <Input
                  isRequired
                  label="Name"
                  value={deptForm.name}
                  onChange={(e) =>
                    setDeptForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
                <Input
                  label="Code"
                  description="Optional. Defaults to the name in capitals."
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
                  Cancel
                </Button>
                <Button
                  color="primary"
                  isDisabled={!deptForm.name.trim()}
                  isLoading={saving}
                  onPress={saveDept}
                >
                  Save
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
