'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  CardBody,
  Checkbox,
  CheckboxGroup,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Spinner,
  Textarea
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Add, Edit2, Lock1, ShieldTick, Trash } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import {
  BASE_ROLE_LABEL,
  CompanyRole,
  createRole,
  DATA_SCOPES,
  deleteRole,
  errorMessage,
  listPermissions,
  listRoles,
  updateRole
} from '@/backend/management';

type Permission = { key: string; label: string };

const BASE_ROLE_HELP: Record<string, string> = {
  USER: 'Own attendance, leave and overtime only.',
  MANAGER_ADMIN: 'Can approve the requests of employees they manage.',
  HR_ADMIN: 'Full HR access to the whole company.',
  CEO: 'Company leadership view.'
};

/**
 * Roles & permissions of the company. Built-in roles cannot be deleted.
 * {@code embedded}: shown as a tab of Settings (no page header or outer padding).
 */
export default function RolesSettings({
  embedded = false
}: {
  embedded?: boolean;
}) {
  const [roles, setRoles] = useState<CompanyRole[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<CompanyRole | null>(null);
  const [isOpen, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    description: '',
    baseRole: 'USER',
    permissions: [] as string[],
    dataScope: '' as string
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, p] = await Promise.all([listRoles(), listPermissions()]);
      setRoles(r.data.payload || []);
      setPermissions(p.data.payload || []);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not load roles.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const label = (key: string) =>
    permissions.find((p) => p.key === key)?.label || key;

  const open = (role: CompanyRole | null) => {
    setEditing(role);
    setForm({
      name: role?.name || '',
      description: role?.description || '',
      baseRole: role?.baseRole || 'USER',
      permissions: role?.permissions || [],
      dataScope: role?.dataScope || ''
    });
    setOpen(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      if (editing) {
        await updateRole(editing.id, {
          ...form,
          dataScope: form.dataScope || null
        } as Partial<CompanyRole>);
        toast.success('Role updated');
      } else {
        await createRole({
          ...form,
          dataScope: form.dataScope || null
        } as Partial<CompanyRole>);
        toast.success('Role created');
      }
      setOpen(false);
      load();
    } catch (e) {
      toast.error(errorMessage(e, 'Could not save the role.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (role: CompanyRole) => {
    if (!(await confirmAction(`Delete the role "${role.name}"?`))) return;
    try {
      await deleteRole(role.id);
      toast.success('Role deleted');
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const locked = editing?.system && editing.baseRole === 'HR_ADMIN';

  return (
    <div className={embedded ? '' : 'h-full overflow-y-auto px-5 py-5'}>
      {embedded ? (
        <div className="mb-4 flex justify-end">
          <Button
            color="primary"
            className="bg-indigo-600"
            startContent={<Add size="18" color="currentColor" />}
            onPress={() => open(null)}
          >
            New role
          </Button>
        </div>
      ) : (
        <PageHeader
          icon={<ShieldTick size="24" variant="Bold" color="#596AF4" />}
          title="Roles & Permissions"
          subtitle="Create roles for your company and choose what each one can manage."
          actions={
            <Button
              color="primary"
              startContent={<Add size="18" color="currentColor" />}
              onPress={() => open(null)}
            >
              New role
            </Button>
          }
        />
      )}

      {loading ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${
            embedded ? '2xl:grid-cols-3' : 'xl:grid-cols-3'
          }`}
        >
          {roles.map((r) => (
            <Card key={r.id} className="rounded-2xl shadow-sm">
              <CardBody className="gap-3 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-gray-800 dark:text-white">
                        {r.name}
                      </p>
                      {r.system && (
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] text-gray-500">
                          Built-in
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-gray-500">
                      Access level: {BASE_ROLE_LABEL[r.baseRole]} ·{' '}
                      {DATA_SCOPES.find((d) => d.key === r.effectiveScope)
                        ?.label || 'Whole company'}{' '}
                      · {r.members} {r.members === 1 ? 'person' : 'people'}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    {r.system && r.baseRole === 'HR_ADMIN' ? (
                      <span title="Always has every permission" className="p-2">
                        <Lock1 size="16" color="#9CA3AF" />
                      </span>
                    ) : (
                      <Button
                        isIconOnly
                        size="sm"
                        variant="light"
                        aria-label="Edit"
                        onPress={() => open(r)}
                      >
                        <Edit2 size="16" color="#596AF4" />
                      </Button>
                    )}
                    {!r.system && (
                      <Button
                        isIconOnly
                        size="sm"
                        variant="light"
                        aria-label="Delete"
                        onPress={() => remove(r)}
                      >
                        <Trash size="16" color="#DC2626" />
                      </Button>
                    )}
                  </div>
                </div>
                {r.description && (
                  <p className="text-sm text-gray-600">{r.description}</p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {r.permissions.length === 0 ? (
                    <span className="text-xs text-gray-400">
                      No management access
                    </span>
                  ) : (
                    r.permissions.map((p) => (
                      <span
                        key={p}
                        className="rounded-md bg-[#E5F2FF] px-2 py-0.5 text-xs text-[#3B4BD8]"
                      >
                        {label(p)}
                      </span>
                    ))
                  )}
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      <Modal
        isOpen={isOpen}
        onOpenChange={setOpen}
        size="2xl"
        scrollBehavior="inside"
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>
                {editing ? `Edit ${editing.name}` : 'New role'}
              </ModalHeader>
              <ModalBody>
                <Input
                  isRequired
                  label="Role name"
                  placeholder="e.g. Team Lead"
                  value={form.name}
                  isDisabled={editing?.system || locked}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
                <Textarea
                  label="Description"
                  minRows={2}
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                />
                <Select
                  isRequired
                  label="Access level"
                  description={BASE_ROLE_HELP[form.baseRole]}
                  selectedKeys={[form.baseRole]}
                  isDisabled={editing?.system}
                  onChange={(e) =>
                    e.target.value &&
                    setForm((f) => ({ ...f, baseRole: e.target.value }))
                  }
                >
                  {Object.keys(BASE_ROLE_LABEL).map((k) => (
                    <SelectItem key={k}>{BASE_ROLE_LABEL[k]}</SelectItem>
                  ))}
                </Select>
                <Select
                  label="Can see"
                  description={
                    DATA_SCOPES.find((d) => d.key === form.dataScope)?.help ||
                    'Default for the access level: managers see their units and below, employees only themselves.'
                  }
                  selectedKeys={[form.dataScope || 'DEFAULT']}
                  isDisabled={!!locked}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      dataScope:
                        e.target.value === 'DEFAULT' ? '' : e.target.value
                    }))
                  }
                >
                  {[
                    { key: 'DEFAULT', label: 'Default for the access level' },
                    ...DATA_SCOPES
                  ].map((d) => (
                    <SelectItem key={d.key}>{d.label}</SelectItem>
                  ))}
                </Select>
                <CheckboxGroup
                  label="Can manage"
                  value={form.permissions}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, permissions: v }))
                  }
                  className="mt-2"
                >
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {permissions.map((p) => (
                      <Checkbox key={p.key} value={p.key}>
                        <span className="text-sm">{p.label}</span>
                      </Checkbox>
                    ))}
                  </div>
                </CheckboxGroup>
              </ModalBody>
              <ModalFooter>
                <Button variant="light" onPress={onClose}>
                  Cancel
                </Button>
                <Button
                  color="primary"
                  isDisabled={!form.name.trim()}
                  isLoading={saving}
                  onPress={save}
                >
                  Save
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </div>
  );
}
