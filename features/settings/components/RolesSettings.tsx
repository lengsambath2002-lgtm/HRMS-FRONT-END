'use client';
import CompanyAdmins from '@/features/settings/components/CompanyAdmins';
import { confirmAction } from '@/components/ui/confirm';
import React, { useCallback, useEffect, useState } from 'react';
import {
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
  Textarea
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Add, Edit2, Lock1, ShieldTick, Trash } from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import { StatCardsSkeleton } from '@/components/ui/skeletons';
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ErrorState } from '@/components/ui/error-state';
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
} from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';

type Permission = { key: string; label: string };

/** Descriptions the server gives the built-in roles; shown translated while HR has not changed them. */
const SYSTEM_DESC: Record<string, string> = {
  USER: 'Regular employee: own attendance, leave and overtime.',
  MANAGER_ADMIN: 'Approves the leave and overtime of their team.',
  HR_ADMIN: "Full access to the company's HR.",
  CEO: 'Company leadership.'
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
  const { t } = useI18n();
  const [roles, setRoles] = useState<CompanyRole[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<CompanyRole | null>(null);
  const [isOpen, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    description: '',
    baseRole: 'USER',
    permissions: [] as string[],
    dataScope: '' as string
  });

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [r, p] = await Promise.all([listRoles(), listPermissions()]);
      setRoles(r.data.payload || []);
      setPermissions(p.data.payload || []);
    } catch (e) {
      const msg = errorMessage(e, t('roles.loadFailed'));
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // permission, access level and scope names come from shared constants or the server: translated here by key
  const label = (key: string) => {
    const k = `roles.perm.${key.replace(/\./g, '_')}`;
    const text = t(k);
    return text !== k
      ? text
      : permissions.find((p) => p.key === key)?.label || key;
  };
  const baseLabel = (k: string) =>
    BASE_ROLE_LABEL[k] ? t(`nav.role_${k}`) : k;
  const scopeLabel = (k?: string | null) =>
    DATA_SCOPES.some((d) => d.key === k) ? t(`roles.scope.${k}`) : undefined;
  const scopeHelp = (k?: string | null) =>
    DATA_SCOPES.some((d) => d.key === k)
      ? t(`roles.scopeHelp.${k}`)
      : undefined;
  // built-in roles keep the names and descriptions the server gave them
  const roleName = (r: CompanyRole) =>
    r.system && r.name === BASE_ROLE_LABEL[r.baseRole]
      ? baseLabel(r.baseRole)
      : r.name;
  const roleDesc = (r: CompanyRole) =>
    r.system && r.description === SYSTEM_DESC[r.baseRole]
      ? t(`roles.systemDesc.${r.baseRole}`)
      : r.description;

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
        toast.success(t('roles.updated'));
      } else {
        await createRole({
          ...form,
          dataScope: form.dataScope || null
        } as Partial<CompanyRole>);
        toast.success(t('roles.created'));
      }
      setOpen(false);
      load();
    } catch (e) {
      toast.error(errorMessage(e, t('roles.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const remove = async (role: CompanyRole) => {
    if (!(await confirmAction(t('roles.deleteConfirm', { name: role.name }))))
      return;
    try {
      await deleteRole(role.id);
      toast.success(t('roles.deleted'));
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const locked = editing?.system && editing.baseRole === 'HR_ADMIN';

  const newRole = (
    <Button type="button" onClick={() => open(null)} className="shrink-0">
      <Add size="18" color="currentColor" aria-hidden />
      {t('roles.newRole')}
    </Button>
  );

  const content = (
    <>
      <CompanyAdmins />
      {/* the same heading row embedded or on its own page, so the New role action is always in one place */}
      {embedded ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-foreground">
              {t('nav.roles')}
            </h3>
            <p className="text-sm text-muted-foreground">
              {t('roles.pageSubtitle')}
            </p>
          </div>
          {newRole}
        </div>
      ) : (
        <PageHeader
          icon={<ShieldTick size="24" variant="Bold" color="currentColor" />}
          title={t('nav.roles')}
          subtitle={t('roles.pageSubtitle')}
          actions={newRole}
        />
      )}

      {loading ? (
        <StatCardsSkeleton
          count={3}
          className={`gap-4 md:grid-cols-2 ${
            embedded ? 'xl:grid-cols-2 2xl:grid-cols-3' : 'xl:grid-cols-3'
          }`}
        />
      ) : loadError && roles.length === 0 ? (
        <ErrorState message={loadError} onRetry={load} />
      ) : (
        <ul
          className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${
            embedded ? '2xl:grid-cols-3' : 'xl:grid-cols-3'
          }`}
        >
          {roles.map((r) => (
            <li key={r.id}>
              <Card className="flex h-full flex-col gap-3 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold text-foreground">
                        {roleName(r)}
                      </h4>
                      {r.system && (
                        <Badge tone="neutral">{t('roles.builtIn')}</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {t('roles.accessLevelValue', {
                        level: baseLabel(r.baseRole)
                      })}{' '}
                      ·{' '}
                      {scopeLabel(r.effectiveScope) || t('roles.scope.COMPANY')}{' '}
                      ·{' '}
                      {t(
                        r.members === 1
                          ? 'roles.personCount'
                          : 'roles.peopleCount',
                        { n: r.members }
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    {r.system && r.baseRole === 'HR_ADMIN' ? (
                      <span
                        title={t('roles.alwaysAll')}
                        className="flex h-10 w-10 items-center justify-center text-muted-foreground"
                      >
                        <Lock1 size="18" color="currentColor" aria-hidden />
                        <span className="sr-only">{t('roles.alwaysAll')}</span>
                      </span>
                    ) : (
                      <IconButton
                        label={`${t('common.edit')}: ${roleName(r)}`}
                        icon={<Edit2 size="18" color="currentColor" />}
                        onClick={() => open(r)}
                      />
                    )}
                    {!r.system && (
                      <IconButton
                        label={`${t('common.delete')}: ${roleName(r)}`}
                        variant="danger"
                        icon={<Trash size="18" color="currentColor" />}
                        onClick={() => remove(r)}
                      />
                    )}
                  </div>
                </div>
                {r.description && (
                  <p className="text-sm text-secondary-fg">{roleDesc(r)}</p>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {r.permissions.length === 0 ? (
                    <span className="text-xs text-muted-foreground">
                      {t('roles.noManagement')}
                    </span>
                  ) : (
                    r.permissions.map((p) => (
                      <Badge key={p} tone="brand">
                        {label(p)}
                      </Badge>
                    ))
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Modal
        isOpen={isOpen}
        onOpenChange={setOpen}
        size="2xl"
        placement="auto"
        scrollBehavior="inside"
      >
        <ModalContent>
          {(onClose) => (
            <>
              <ModalHeader>
                {editing
                  ? t('roles.editTitle', { name: roleName(editing) })
                  : t('roles.newRole')}
              </ModalHeader>
              <ModalBody className="gap-4">
                <Input
                  variant="bordered"
                  labelPlacement="outside"
                  isRequired
                  label={t('roles.roleName')}
                  placeholder={t('roles.roleNamePlaceholder')}
                  value={editing?.system ? roleName(editing) : form.name}
                  isDisabled={editing?.system || locked}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
                <Textarea
                  variant="bordered"
                  labelPlacement="outside"
                  label={t('roles.description')}
                  minRows={2}
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                />
                <Select
                  isRequired
                  variant="bordered"
                  labelPlacement="outside"
                  label={t('roles.accessLevel')}
                  description={
                    BASE_ROLE_LABEL[form.baseRole]
                      ? t(`roles.baseHelp.${form.baseRole}`)
                      : undefined
                  }
                  selectedKeys={[form.baseRole]}
                  isDisabled={editing?.system}
                  onChange={(e) =>
                    e.target.value &&
                    setForm((f) => ({ ...f, baseRole: e.target.value }))
                  }
                >
                  {Object.keys(BASE_ROLE_LABEL).map((k) => (
                    <SelectItem key={k}>{baseLabel(k)}</SelectItem>
                  ))}
                </Select>
                <Select
                  variant="bordered"
                  labelPlacement="outside"
                  label={t('roles.canSee')}
                  description={
                    scopeHelp(form.dataScope) || t('roles.defaultScopeHelp')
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
                    { key: 'DEFAULT', label: t('roles.defaultScope') },
                    ...DATA_SCOPES.map((d) => ({
                      key: d.key,
                      label: scopeLabel(d.key) || d.label
                    }))
                  ].map((d) => (
                    <SelectItem key={d.key}>{d.label}</SelectItem>
                  ))}
                </Select>
                <CheckboxGroup
                  label={t('roles.canManage')}
                  value={form.permissions}
                  onValueChange={(v) =>
                    setForm((f) => ({ ...f, permissions: v }))
                  }
                  classNames={{ label: 'text-sm font-medium text-foreground' }}
                >
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {permissions.map((p) => (
                      <Checkbox key={p.key} value={p.key}>
                        <span className="text-sm">{label(p.key)}</span>
                      </Checkbox>
                    ))}
                  </div>
                </CheckboxGroup>
              </ModalBody>
              <ModalFooter>
                <Button type="button" variant="ghost" onClick={onClose}>
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  disabled={!form.name.trim()}
                  loading={saving}
                  onClick={save}
                >
                  {t('common.save')}
                </Button>
              </ModalFooter>
            </>
          )}
        </ModalContent>
      </Modal>
    </>
  );

  return embedded ? (
    <div className="space-y-4">{content}</div>
  ) : (
    <PageShell width="wide">{content}</PageShell>
  );
}
