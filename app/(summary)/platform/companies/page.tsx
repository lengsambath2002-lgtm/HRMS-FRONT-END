'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Card,
  CardBody,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Tabs,
  Textarea
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Buildings2, Edit2, SearchNormal1 } from 'iconsax-react';
import PageHeader, { StatusPill } from '@/components/management/PageHeader';
import PlatformAdmins from '@/features/platform/components/PlatformAdmins';
import { ListSkeleton } from '@/components/ui/skeletons';
import {
  Company,
  approveCompany,
  errorMessage,
  getCompanyStats,
  listCompanies,
  reactivateCompany,
  resetCompanyUserPassword,
  rejectCompany,
  suspendCompany,
  updateCompany
} from '@/features/employees/api/management';

type Stats = {
  active: number;
  pending: number;
  suspended: number;
  rejected: number;
  employees: number;
};

const fmt = (d?: string) => (d ? new Date(d).toLocaleDateString() : '-');

/** Organization management for platform admins: review sign-ups, edit, suspend companies. */
export default function CompaniesPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('PENDING');
  const [q, setQ] = useState('');
  const [forbidden, setForbidden] = useState(false);

  const [editing, setEditing] = useState<Company | null>(null);
  const [form, setForm] = useState({
    name: '',
    code: '',
    contactEmail: '',
    contactPhone: '',
    address: ''
  });
  const [reasonFor, setReasonFor] = useState<{
    company: Company;
    action: 'reject' | 'suspend';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, s] = await Promise.all([listCompanies(), getCompanyStats()]);
      setCompanies(list.data.payload || []);
      setStats(s.data.payload);
    } catch (e: any) {
      if (e?.response?.status === 403) setForbidden(true);
      else toast.error(errorMessage(e, 'Could not load companies.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return companies.filter(
      (c) =>
        (tab === 'ALL' || c.status === tab) &&
        (!s ||
          [c.name, c.code, c.adminName, c.adminEmail, c.contactEmail]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(s)))
    );
  }, [companies, tab, q]);

  const act = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(ok);
      load();
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (c: Company) => {
    setEditing(c);
    setForm({
      name: c.name || '',
      code: c.code || '',
      contactEmail: c.contactEmail || '',
      contactPhone: c.contactPhone || '',
      address: c.address || ''
    });
  };

  if (forbidden) {
    return (
      <div className="flex h-full items-center justify-center text-gray-500">
        Only platform admins can manage companies.
      </div>
    );
  }

  const cards = [
    {
      key: 'PENDING',
      label: 'Waiting approval',
      value: stats?.pending,
      color: 'text-amber-600'
    },
    {
      key: 'ACTIVE',
      label: 'Active companies',
      value: stats?.active,
      color: 'text-green-600'
    },
    {
      key: 'SUSPENDED',
      label: 'Suspended',
      value: stats?.suspended,
      color: 'text-red-600'
    },
    {
      key: 'ALL',
      label: 'Employees in total',
      value: stats?.employees,
      color: 'text-[#596AF4]'
    }
  ];

  return (
    <div className="h-full overflow-y-auto px-5 py-5">
      <PageHeader
        icon={<Buildings2 size="24" variant="Bold" color="#596AF4" />}
        title="Companies"
        subtitle="Every company on CO-HR. Approve new sign-ups, edit details, suspend access."
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <Card
            key={c.key}
            isPressable
            onPress={() => setTab(c.key)}
            className="rounded-2xl shadow-sm"
          >
            <CardBody className="p-4">
              <p className="text-xs text-gray-500">{c.label}</p>
              <p className={`mt-1 text-2xl font-bold ${c.color}`}>
                {c.value ?? '-'}
              </p>
            </CardBody>
          </Card>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          selectedKey={tab}
          onSelectionChange={(k) => setTab(String(k))}
          variant="underlined"
          color="primary"
        >
          <Tab key="PENDING" title="Pending" />
          <Tab key="ACTIVE" title="Active" />
          <Tab key="SUSPENDED" title="Suspended" />
          <Tab key="REJECTED" title="Rejected" />
          <Tab key="ALL" title="All" />
        </Tabs>
        <Input
          className="max-w-xs"
          size="sm"
          placeholder="Search company, code, admin"
          startContent={<SearchNormal1 size="16" color="#9CA3AF" />}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {loading && visible.length === 0 ? (
        <ListSkeleton rows={6} columns={7} className="mt-3" />
      ) : (
        <Table aria-label="Companies" removeWrapper isStriped className="mt-3">
          <TableHeader>
            <TableColumn>COMPANY</TableColumn>
            <TableColumn>CODE</TableColumn>
            <TableColumn>ADMIN</TableColumn>
            <TableColumn>EMPLOYEES</TableColumn>
            <TableColumn>REGISTERED</TableColumn>
            <TableColumn>STATUS</TableColumn>
            <TableColumn align="end"> </TableColumn>
          </TableHeader>
          <TableBody
            isLoading={loading}
            emptyContent={
              loading
                ? ' '
                : tab === 'PENDING'
                ? 'No companies are waiting for approval.'
                : 'No companies.'
            }
          >
            {visible.map((c) => (
              <TableRow key={c.id}>
                <TableCell>
                  <div className="font-medium">{c.name}</div>
                  <div className="text-xs text-gray-500">
                    {[c.contactPhone, c.address].filter(Boolean).join(' · ') ||
                      c.id}
                  </div>
                </TableCell>
                <TableCell className="font-mono text-xs">{c.code}</TableCell>
                <TableCell>
                  <div>{c.adminName || '-'}</div>
                  <div className="text-xs text-gray-500">
                    {c.adminEmail || c.contactEmail}
                  </div>
                </TableCell>
                <TableCell>{c.employeeCount}</TableCell>
                <TableCell>{fmt(c.createdAt)}</TableCell>
                <TableCell>
                  <StatusPill kind="company" status={c.status} />
                  {c.reason && (
                    <div
                      className="mt-1 max-w-[180px] truncate text-xs text-gray-500"
                      title={c.reason}
                    >
                      {c.reason}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    {(c.status === 'PENDING' || c.status === 'REJECTED') && (
                      <Button
                        size="sm"
                        color="success"
                        variant="flat"
                        isDisabled={busy}
                        onPress={() =>
                          act(() => approveCompany(c.id), `${c.name} approved`)
                        }
                      >
                        Approve
                      </Button>
                    )}
                    {c.status === 'PENDING' && (
                      <Button
                        size="sm"
                        color="danger"
                        variant="light"
                        isDisabled={busy}
                        onPress={() => {
                          setReason('');
                          setReasonFor({ company: c, action: 'reject' });
                        }}
                      >
                        Reject
                      </Button>
                    )}
                    {c.status === 'ACTIVE' && (
                      <Button
                        size="sm"
                        color="danger"
                        variant="light"
                        isDisabled={busy}
                        onPress={() => {
                          setReason('');
                          setReasonFor({ company: c, action: 'suspend' });
                        }}
                      >
                        Suspend
                      </Button>
                    )}
                    {c.status === 'SUSPENDED' && (
                      <Button
                        size="sm"
                        color="primary"
                        variant="flat"
                        isDisabled={busy}
                        onPress={() =>
                          act(
                            () => reactivateCompany(c.id),
                            `${c.name} reactivated`
                          )
                        }
                      >
                        Reactivate
                      </Button>
                    )}
                    {c.status === 'ACTIVE' && c.adminId && (
                      <Button
                        size="sm"
                        variant="light"
                        isDisabled={busy}
                        onPress={async () =>
                          (await confirmAction(
                            `Email a temporary password to ${
                              c.adminName || c.adminId
                            }?`,
                            { danger: false }
                          )) &&
                          act(
                            () => resetCompanyUserPassword(c.id, c.adminId!),
                            'Temporary password emailed'
                          )
                        }
                      >
                        Reset admin password
                      </Button>
                    )}
                    <Button
                      isIconOnly
                      size="sm"
                      variant="light"
                      aria-label="Edit"
                      onPress={() => openEdit(c)}
                    >
                      <Edit2 size="16" color="#596AF4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <div className="mt-10">
        <h2 className="text-lg font-semibold">Platform admins</h2>
        <p className="mb-3 text-sm text-gray-500">
          People who can manage every company. Add someone by their company and
          login ID; there is always at least one.
        </p>
        <PlatformAdmins companies={companies} />
      </div>

      {/* Edit company */}
      <Modal
        isOpen={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        size="lg"
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>Edit {editing?.name}</ModalHeader>
              <ModalBody>
                <Input
                  isRequired
                  label="Company name"
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
                <Input
                  label="Company code"
                  description="Employees use it to sign up. Changing it stops the old code from working."
                  value={form.code}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      code: e.target.value.toUpperCase()
                    }))
                  }
                />
                <Input
                  type="email"
                  label="Contact email"
                  value={form.contactEmail}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, contactEmail: e.target.value }))
                  }
                />
                <Input
                  type="tel"
                  label="Contact phone"
                  value={form.contactPhone}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, contactPhone: e.target.value }))
                  }
                />
                <Input
                  label="Address"
                  value={form.address}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, address: e.target.value }))
                  }
                />
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose}>
                  Cancel
                </Button>
                <Button
                  color="primary"
                  isLoading={busy}
                  isDisabled={!form.name.trim()}
                  onPress={async () => {
                    if (
                      editing &&
                      (await act(
                        () => updateCompany(editing.id, form),
                        'Company updated'
                      ))
                    )
                      setEditing(null);
                  }}
                >
                  Save
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>

      {/* Reject / suspend with a reason */}
      <Modal
        isOpen={!!reasonFor}
        onOpenChange={(o) => !o && setReasonFor(null)}
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>
                {reasonFor?.action === 'reject' ? 'Reject' : 'Suspend'}{' '}
                {reasonFor?.company.name}
              </ModalHeader>
              <ModalBody>
                <p className="text-sm text-gray-600">
                  {reasonFor?.action === 'reject'
                    ? 'The company admin is emailed that the registration was not approved.'
                    : 'Nobody in this company can sign in until you reactivate it. The admin is emailed.'}
                </p>
                <Textarea
                  label="Reason (included in the email)"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose}>
                  Cancel
                </Button>
                <Button
                  color="danger"
                  isLoading={busy}
                  onPress={async () => {
                    if (!reasonFor) return;
                    const { company, action } = reasonFor;
                    const ok = await act(
                      () =>
                        action === 'reject'
                          ? rejectCompany(company.id, reason)
                          : suspendCompany(company.id, reason),
                      `${company.name} ${
                        action === 'reject' ? 'rejected' : 'suspended'
                      }`
                    );
                    if (ok) setReasonFor(null);
                  }}
                >
                  {reasonFor?.action === 'reject' ? 'Reject' : 'Suspend'}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}
