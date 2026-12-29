'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useState } from 'react';
import {
  Button,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem,
  Switch
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Add, ArrowRight, Edit2, Trash, Repeat } from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  APPROVER_TYPES,
  data,
  Delegation,
  deleteDelegation,
  deleteWorkflow,
  listDelegations,
  listWorkflows,
  OrgTree,
  orgPeople,
  orgTree,
  OrgUnit,
  Person,
  previewWorkflow,
  REQUEST_TYPES,
  saveDelegation,
  saveWorkflow,
  UNIT_TYPES,
  Workflow,
  WorkflowStep
} from '@/features/org/api/org';
import {
  EmptyState,
  PersonAvatar,
  PersonPicker,
  UnitPicker,
  UnitTypeIcon
} from '@/features/org/components/common';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { PanelSkeleton } from '@/components/ui/skeletons';
import { IconButton } from '@/components/ui/icon-button';

type T = (key: string, vars?: Record<string, string | number>) => string;

const stepLabel = (s: WorkflowStep, t: T) => {
  if (s.approverType === 'SPECIFIC_USER')
    return s.approverName || t('org.specificPerson');
  if (s.approverType === 'UNIT_TYPE_HEAD') {
    return t('org.typeHead', {
      type: s.unitType ? t(`org.type.${s.unitType}`) : t('org.unit')
    });
  }
  return APPROVER_TYPES.some((a) => a.key === s.approverType)
    ? t(`org.approver.${s.approverType}`)
    : s.approverType;
};

/** Approval workflows per request type and unit, delegations, and a "who approves" preview. */
export default function WorkflowsView({ canEdit }: { canEdit: boolean }) {
  const { t } = useI18n();
  const [workflows, setWorkflows] = useState<Workflow[] | null>(null);
  const [delegations, setDelegations] = useState<Delegation[]>([]);
  const [units, setUnits] = useState<OrgUnit[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [editing, setEditing] = useState<Workflow | 'new' | null>(null);
  const [delegating, setDelegating] = useState<Delegation | 'new' | null>(null);
  const [preview, setPreview] = useState<{
    userId: number | null;
    type: string;
    result: any;
  }>({ userId: null, type: 'LEAVE', result: null });

  const load = async () => {
    try {
      const [w, d, tr, p] = await Promise.all([
        listWorkflows(),
        listDelegations(),
        orgTree(),
        orgPeople()
      ]);
      setWorkflows(data<Workflow[]>(w) || []);
      setDelegations(data<Delegation[]>(d) || []);
      setUnits(data<OrgTree>(tr)?.units || []);
      setPeople(data<Person[]>(p) || []);
    } catch (e) {
      toast.error(errorMessage(e, t('empxOrgset.loadWorkflowsFailed')));
    }
  };
  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!preview.userId) return;
    previewWorkflow(preview.userId, preview.type)
      .then((r) => setPreview((p) => ({ ...p, result: data(r) })))
      .catch((e) => toast.error(errorMessage(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preview.userId, preview.type, workflows]);

  const removeWorkflow = async (w: Workflow) => {
    if (
      !(await confirmAction(t('org.deleteWorkflowConfirm', { name: w.name })))
    )
      return;
    try {
      await deleteWorkflow(w.id);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const removeDelegation = async (d: Delegation) => {
    if (!(await confirmAction(t('org.deleteDelegationConfirm')))) return;
    try {
      await deleteDelegation(d.id);
      load();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  if (!workflows) {
    return (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <PanelSkeleton rows={4} />
        <PanelSkeleton rows={3} />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4">
        <section className="rounded-2xl border border-border bg-background p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-foreground">
                {t('org.workflowsTitle')}
              </h3>
              <p className="text-sm text-muted-foreground">
                {t('org.workflowsHint')}
              </p>
            </div>
            {canEdit && (
              <Button
                size="sm"
                color="primary"
                startContent={<Add size="16" color="currentColor" />}
                onPress={() => setEditing('new')}
              >
                {t('org.newWorkflow')}
              </Button>
            )}
          </div>
          {workflows.length === 0 ? (
            <EmptyState
              title={t('org.noWorkflows')}
              hint={t('org.noWorkflowsHint')}
            />
          ) : (
            <div className="space-y-2">
              {workflows.map((w) => (
                <div
                  key={w.id}
                  className={`rounded-2xl border border-border p-4 ${
                    w.active ? '' : 'bg-gray-50 dark:bg-white/5'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <Chip size="sm" variant="flat" color="primary">
                        {t(`org.request.${w.requestType}`)}
                      </Chip>
                      <span className="break-words font-medium text-foreground">
                        {w.name}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {w.unitPath || t('org.wholeCompany')}
                      </span>
                      {!w.active && (
                        <Chip size="sm" variant="flat">
                          {t('org.off')}
                        </Chip>
                      )}
                    </div>
                    {canEdit && (
                      <div className="flex">
                        <IconButton
                          label={t('common.edit')}
                          icon={<Edit2 size="18" color="currentColor" />}
                          onClick={() => setEditing(w)}
                        />
                        <IconButton
                          label={t('common.delete')}
                          variant="danger"
                          icon={<Trash size="18" color="currentColor" />}
                          onClick={() => removeWorkflow(w)}
                        />
                      </div>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-neutral-soft px-3 py-1 text-xs text-neutral-text">
                      {t('org.request_')}
                    </span>
                    {w.steps.map((s, i) => (
                      <React.Fragment key={i}>
                        <ArrowRight
                          size="14"
                          color="currentColor"
                          className="text-gray-400"
                          aria-hidden
                        />
                        <span className="rounded-full bg-primary-soft px-3 py-1 text-xs text-primary-text">
                          <b>{i + 1}.</b> {stepLabel(s, t)}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-background p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-foreground">
                {t('org.delegations')}
              </h3>
              <p className="text-sm text-muted-foreground">
                {t('org.delegationsHint')}
              </p>
            </div>
            <Button
              size="sm"
              variant="flat"
              color="primary"
              startContent={<Repeat size="16" color="currentColor" />}
              onPress={() => setDelegating('new')}
            >
              {t('org.delegate')}
            </Button>
          </div>
          {delegations.length === 0 ? (
            <EmptyState title={t('org.noDelegations')} />
          ) : (
            <div className="divide-y divide-border">
              {delegations.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center gap-3 py-2.5"
                >
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <PersonAvatar name={d.delegatorName} size={26} />
                    <span className="text-sm">{d.delegatorName}</span>
                    <ArrowRight
                      size="14"
                      color="currentColor"
                      className="text-muted-foreground"
                      aria-label={t('org.approvesInstead')}
                    />
                    <PersonAvatar name={d.delegateName} size={26} />
                    <span className="text-sm">{d.delegateName}</span>
                  </div>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {d.startDate} → {d.endDate} ·{' '}
                    {d.requestType
                      ? t(`org.request.${d.requestType}`)
                      : t('org.allRequests')}
                  </span>
                  {d.inEffect && (
                    <Chip size="sm" color="success" variant="flat">
                      {t('org.inEffect')}
                    </Chip>
                  )}
                  {!d.active && (
                    <Chip size="sm" variant="flat">
                      {t('org.off')}
                    </Chip>
                  )}
                  <div className="ml-auto flex">
                    <IconButton
                      label={t('common.edit')}
                      icon={<Edit2 size="18" color="currentColor" />}
                      onClick={() => setDelegating(d)}
                    />
                    <IconButton
                      label={t('common.delete')}
                      variant="danger"
                      icon={<Trash size="18" color="currentColor" />}
                      onClick={() => removeDelegation(d)}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="h-fit rounded-2xl border border-border bg-background p-4 sm:p-5">
        <h3 className="text-lg font-semibold text-foreground">
          {t('org.whoApproves')}
        </h3>
        <p className="mb-3 text-sm text-muted-foreground">
          {t('org.whoApprovesHint')}
        </p>
        <div className="space-y-3">
          <PersonPicker
            people={people}
            value={preview.userId}
            onChange={(id) =>
              setPreview((p) => ({ ...p, userId: id, result: null }))
            }
          />
          <Select
            label={t('org.request_')}
            selectedKeys={[preview.type]}
            onChange={(e) =>
              e.target.value &&
              setPreview((p) => ({ ...p, type: e.target.value }))
            }
          >
            {REQUEST_TYPES.map((rt) => (
              <SelectItem key={rt}>{t(`org.request.${rt}`)}</SelectItem>
            ))}
          </Select>
        </div>
        {preview.result && (
          <div className="mt-4">
            <p className="text-sm text-muted-foreground">
              {preview.result.workflow ? (
                <>
                  {t('org.workflowLabel')}:{' '}
                  <b>{preview.result.workflow.name}</b>
                </>
              ) : (
                t('org.noWorkflowApplies')
              )}
            </p>
            <ol className="mt-2 space-y-1.5">
              {(preview.result.approvers || []).map((a: any) => (
                <li
                  key={`${a.level}-${a.managerId}`}
                  className="flex items-center gap-2"
                >
                  <span className="min-w-6 text-xs font-medium tabular-nums text-muted-foreground">
                    {t('empxOrgset.levelN', { n: a.level })}
                  </span>
                  <PersonAvatar name={a.managerName} size={24} />
                  <span className="text-sm">{a.managerName}</span>
                </li>
              ))}
              {(preview.result.approvers || []).length === 0 && (
                <li className="text-sm text-warning-text">
                  {t('org.nobodyApproves')}
                </li>
              )}
            </ol>
          </div>
        )}
      </section>

      <WorkflowDialog
        editing={editing}
        onClose={() => setEditing(null)}
        units={units}
        people={people}
        onSaved={(w) => setWorkflows(w)}
      />
      <DelegationDialog
        editing={delegating}
        onClose={() => setDelegating(null)}
        people={people}
        canEdit={canEdit}
        onSaved={(d) => setDelegations(d)}
      />
    </div>
  );
}

function WorkflowDialog({
  editing,
  onClose,
  units,
  people,
  onSaved
}: {
  editing: Workflow | 'new' | null;
  onClose: () => void;
  units: OrgUnit[];
  people: Person[];
  onSaved: (w: Workflow[]) => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<{
    name: string;
    requestType: string;
    unitId: number | null;
    active: boolean;
    steps: WorkflowStep[];
  }>({
    name: '',
    requestType: 'LEAVE',
    unitId: null,
    active: true,
    steps: []
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!editing) return;
    if (editing === 'new') {
      setForm({
        name: '',
        requestType: 'LEAVE',
        unitId: null,
        active: true,
        steps: [{ approverType: 'UNIT_HEAD' }, { approverType: 'HR_ADMIN' }]
      });
    } else {
      setForm({
        name: editing.name,
        requestType: editing.requestType,
        unitId: editing.unitId,
        active: editing.active,
        steps: editing.steps.map((s) => ({ ...s }))
      });
    }
  }, [editing]);

  if (!editing) return null;
  const setStep = (i: number, patch: Partial<WorkflowStep>) =>
    setForm((f) => ({
      ...f,
      steps: f.steps.map((s, j) => (j === i ? { ...s, ...patch } : s))
    }));

  const save = async () => {
    setSaving(true);
    try {
      const res = await saveWorkflow(
        editing === 'new' ? null : editing.id,
        form
      );
      onSaved(data<Workflow[]>(res));
      toast.success(t('empxOrgset.workflowSaved'));
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, t('empxOrgset.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onOpenChange={(o) => !o && onClose()}
      size="2xl"
      placement="auto"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader>
          {editing === 'new'
            ? t('org.newWorkflow')
            : t('org.editUnit', { name: editing.name })}
        </ModalHeader>
        <ModalBody>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              isRequired
              label={t('org.name')}
              placeholder={t('org.workflowNamePlaceholder')}
              value={form.name}
              onValueChange={(v) => setForm((f) => ({ ...f, name: v }))}
            />
            <Select
              label={t('org.request_')}
              selectedKeys={[form.requestType]}
              onChange={(e) =>
                e.target.value &&
                setForm((f) => ({ ...f, requestType: e.target.value }))
              }
            >
              {REQUEST_TYPES.map((rt) => (
                <SelectItem key={rt}>{t(`org.request.${rt}`)}</SelectItem>
              ))}
            </Select>
          </div>
          <UnitPicker
            label={t('org.appliesTo')}
            units={units}
            value={form.unitId}
            onChange={(v) => setForm((f) => ({ ...f, unitId: v }))}
            allowNone
            noneLabel={t('org.wholeCompanyDefault')}
          />
          <p className="text-xs text-muted-foreground">
            {t('org.workflowCoversHint')}
          </p>
          <p className="mt-2 text-sm font-semibold text-foreground">
            {t('org.approvalLevels')}
          </p>
          {form.steps.map((s, i) => (
            <div
              key={i}
              className="flex flex-wrap items-center gap-2 rounded-2xl bg-gray-50 p-3 dark:bg-white/5"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1 basis-full sm:basis-48">
                <Select
                  size="sm"
                  label={t('org.approverLabel')}
                  selectedKeys={[s.approverType]}
                  onChange={(e) =>
                    e.target.value &&
                    setStep(i, { approverType: e.target.value as any })
                  }
                >
                  {APPROVER_TYPES.map((a) => (
                    <SelectItem
                      key={a.key}
                      description={t(`org.approverHelp.${a.key}`)}
                    >
                      {t(`org.approver.${a.key}`)}
                    </SelectItem>
                  ))}
                </Select>
              </div>
              {s.approverType === 'UNIT_TYPE_HEAD' && (
                <div className="w-full sm:w-44">
                  <Select
                    size="sm"
                    label={t('org.unitType')}
                    selectedKeys={s.unitType ? [s.unitType] : []}
                    onChange={(e) => setStep(i, { unitType: e.target.value })}
                  >
                    {UNIT_TYPES.map((ut) => (
                      <SelectItem
                        key={ut.key}
                        textValue={t(`org.type.${ut.key}`)}
                        startContent={
                          <UnitTypeIcon type={ut.key} size={14} boxed />
                        }
                      >
                        {t(`org.type.${ut.key}`)}
                      </SelectItem>
                    ))}
                  </Select>
                </div>
              )}
              {s.approverType === 'SPECIFIC_USER' && (
                <div className="w-full sm:w-60">
                  <PersonPicker
                    label={t('org.person')}
                    people={people}
                    value={s.approverUserId ?? null}
                    onChange={(id) => setStep(i, { approverUserId: id })}
                  />
                </div>
              )}
              <IconButton
                label={t('empxOrgset.removeLevel')}
                variant="danger"
                icon={<Trash size="18" color="currentColor" />}
                disabled={form.steps.length === 1}
                onClick={() =>
                  setForm((f) => ({
                    ...f,
                    steps: f.steps.filter((_, j) => j !== i)
                  }))
                }
              />
            </div>
          ))}
          {form.steps.length < 10 && (
            <Button
              size="sm"
              variant="flat"
              startContent={<Add size="16" color="currentColor" />}
              onPress={() =>
                setForm((f) => ({
                  ...f,
                  steps: [...f.steps, { approverType: 'PARENT_UNIT_HEAD' }]
                }))
              }
            >
              {t('org.addLevel')}
            </Button>
          )}
          <Switch
            color="success"
            size="sm"
            isSelected={form.active}
            onValueChange={(v) => setForm((f) => ({ ...f, active: v }))}
          >
            <span className="text-sm">{t('org.active')}</span>
          </Switch>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('org.cancel')}
          </Button>
          <Button
            color="primary"
            isLoading={saving}
            isDisabled={!form.name.trim() || !form.steps.length}
            onPress={save}
          >
            {t('org.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

function DelegationDialog({
  editing,
  onClose,
  people,
  canEdit,
  onSaved
}: {
  editing: Delegation | 'new' | null;
  onClose: () => void;
  people: Person[];
  canEdit: boolean;
  onSaved: (d: Delegation[]) => void;
}) {
  const { t } = useI18n();
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!editing) return;
    const d = editing === 'new' ? null : editing;
    setForm({
      delegatorId: d?.delegatorId ?? null,
      delegateId: d?.delegateId ?? null,
      startDate: d?.startDate || today,
      endDate: d?.endDate || today,
      requestType: d?.requestType || '',
      reason: d?.reason || '',
      active: d?.active ?? true
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);
  if (!editing) return null;
  const set = (k: string, v: any) => setForm((f) => ({ ...f, [k]: v }));
  const save = async () => {
    setSaving(true);
    try {
      const body: Record<string, any> = {
        ...form,
        requestType: form.requestType || null
      };
      if (!body.delegatorId) delete body.delegatorId;
      const res = await saveDelegation(
        editing === 'new' ? null : editing.id,
        body
      );
      onSaved(data<Delegation[]>(res));
      toast.success(t('empxOrgset.delegationSaved'));
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, t('empxOrgset.saveFailed')));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      isOpen
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      placement="auto"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader>{t('org.delegateApprovals')}</ModalHeader>
        <ModalBody>
          {canEdit && (
            <PersonPicker
              label={t('org.approverAway')}
              placeholder={t('org.emptyMe')}
              people={people}
              value={form.delegatorId}
              onChange={(id) => set('delegatorId', id)}
            />
          )}
          <PersonPicker
            isRequired
            label={t('org.approvesInstead')}
            people={people}
            value={form.delegateId}
            onChange={(id) => set('delegateId', id)}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              type="date"
              label={t('org.from')}
              value={form.startDate}
              onValueChange={(v) => set('startDate', v)}
            />
            <Input
              type="date"
              label={t('org.until')}
              value={form.endDate}
              onValueChange={(v) => set('endDate', v)}
            />
          </div>
          <Select
            label={t('org.requests')}
            selectedKeys={[form.requestType || 'ALL']}
            onChange={(e) =>
              set('requestType', e.target.value === 'ALL' ? '' : e.target.value)
            }
          >
            {['ALL', ...REQUEST_TYPES].map((rt) => (
              <SelectItem key={rt}>
                {rt === 'ALL' ? t('org.allRequests') : t(`org.request.${rt}`)}
              </SelectItem>
            ))}
          </Select>
          <Input
            label={t('org.reason')}
            placeholder={t('org.reasonPlaceholder')}
            value={form.reason}
            onValueChange={(v) => set('reason', v)}
          />
          {editing !== 'new' && (
            <Switch
              color="success"
              size="sm"
              isSelected={!!form.active}
              onValueChange={(v) => set('active', v)}
            >
              <span className="text-sm">{t('org.active')}</span>
            </Switch>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('org.cancel')}
          </Button>
          <Button
            color="primary"
            isLoading={saving}
            isDisabled={!form.delegateId}
            onPress={save}
          >
            {t('org.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
