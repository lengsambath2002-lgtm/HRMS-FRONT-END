'use client';
import React, { useEffect, useMemo, useState } from 'react';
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
  Switch,
  Textarea
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/features/employees/api/management';
import {
  createUnit,
  mayBeUnder,
  moveUnit,
  OrgUnit,
  Person,
  UNIT_TYPES,
  UnitType,
  updateUnit
} from '@/features/org/api/org';
import {
  PersonPicker,
  UnitPicker,
  UnitTypeIcon
} from '@/features/org/components/common';
import { useI18n } from '@/lib/i18n/LanguageProvider';

/** Create a unit (optionally under a parent) or edit one. */
export default function UnitDialog({
  isOpen,
  onClose,
  unit,
  parentId,
  units,
  people,
  onSaved
}: {
  isOpen: boolean;
  onClose: () => void;
  unit: OrgUnit | null;
  parentId?: number | null;
  units: OrgUnit[];
  people: Person[];
  onSaved: (id: number) => void;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState({
    name: '',
    code: '',
    unitType: 'DEPARTMENT' as UnitType,
    parentId: null as number | null,
    description: '',
    headUserId: null as number | null,
    active: true
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const parent = units.find(
      (u) => u.id === (unit ? unit.parentId : parentId)
    );
    const childType = (): UnitType => {
      if (!parent) return 'DEPARTMENT';
      const order: UnitType[] = [
        'GROUP',
        'COMPANY',
        'BRANCH',
        'DIVISION',
        'DEPARTMENT',
        'TEAM'
      ];
      const next = order.find(
        (ty) => mayBeUnder(ty, parent.type) && ty !== parent.type
      );
      return next || parent.type;
    };
    setForm({
      name: unit?.name || '',
      code: unit?.code || '',
      unitType: unit?.type || childType(),
      parentId: unit ? unit.parentId : parentId ?? null,
      description: unit?.description || '',
      headUserId: unit?.headUserId ?? null,
      active: unit ? unit.active : true
    });
  }, [isOpen, unit, parentId, units]);

  const parent = units.find((u) => u.id === form.parentId);
  const typeProblem =
    parent && !mayBeUnder(form.unitType, parent.type)
      ? t('org.typeNotUnder', {
          type: t(`org.type.${form.unitType}`),
          parent: t(`org.type.${parent.type}`)
        })
      : null;

  // a unit cannot move under itself or its own sub-units
  const blocked = useMemo(() => {
    if (!unit) return [];
    const ids = new Set<number>([unit.id]);
    let grew = true;
    while (grew) {
      grew = false;
      units.forEach((u) => {
        if (u.parentId && ids.has(u.parentId) && !ids.has(u.id)) {
          ids.add(u.id);
          grew = true;
        }
      });
    }
    return Array.from(ids);
  }, [unit, units]);

  const save = async () => {
    setSaving(true);
    try {
      let id: number;
      if (unit) {
        const body: Record<string, any> = {
          name: form.name,
          code: form.code,
          unitType: form.unitType,
          description: form.description,
          active: form.active
        };
        if (form.headUserId !== unit.headUserId)
          body.headUserId = form.headUserId;
        await updateUnit(unit.id, body);
        if (form.parentId !== unit.parentId) {
          await moveUnit(unit.id, form.parentId);
        }
        id = unit.id;
        toast.success(t('empxOrgset.unitUpdated'));
      } else {
        const res = await createUnit({ ...form, code: form.code || undefined });
        id = res.data?.payload?.id;
        toast.success(t('empxOrgset.unitCreated'));
      }
      onSaved(id);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, t('empxOrgset.unitSaveFailed')));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onOpenChange={(o) => !o && onClose()}
      size="xl"
      placement="auto"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader>
          {unit ? t('org.editUnit', { name: unit.name }) : t('org.newUnit')}
        </ModalHeader>
        <ModalBody>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              isRequired
              autoFocus
              label={t('org.name')}
              placeholder={t('org.unitNamePlaceholder')}
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
            <Select
              isRequired
              label={t('org.typeLabel')}
              selectedKeys={[form.unitType]}
              onChange={(e) =>
                e.target.value &&
                setForm((f) => ({ ...f, unitType: e.target.value as UnitType }))
              }
              errorMessage={typeProblem || undefined}
              isInvalid={!!typeProblem}
              startContent={
                <UnitTypeIcon type={form.unitType} size={14} boxed />
              }
            >
              {UNIT_TYPES.map((ut) => (
                <SelectItem
                  key={ut.key}
                  textValue={t(`org.type.${ut.key}`)}
                  startContent={<UnitTypeIcon type={ut.key} boxed />}
                >
                  {t(`org.type.${ut.key}`)}
                </SelectItem>
              ))}
            </Select>
          </div>
          <UnitPicker
            label={t('org.belongsTo')}
            units={units}
            value={form.parentId}
            excludeIds={blocked}
            allowNone
            noneLabel={t('org.topLevel')}
            onChange={(id) => setForm((f) => ({ ...f, parentId: id }))}
          />
          <PersonPicker
            label={t('org.headOfUnit')}
            placeholder={t('org.optional')}
            people={people}
            value={form.headUserId}
            onChange={(id) => setForm((f) => ({ ...f, headUserId: id }))}
          />
          <p className="-mt-1 text-xs text-muted-foreground">
            {t('org.headHelp')}
          </p>
          <Input
            label={t('org.code')}
            placeholder={t('org.codeAuto')}
            value={form.code}
            onChange={(e) =>
              setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
            }
          />
          <Textarea
            label={t('org.description')}
            minRows={2}
            value={form.description}
            onChange={(e) =>
              setForm((f) => ({ ...f, description: e.target.value }))
            }
          />
          {unit && (
            <Switch
              color="success"
              isSelected={form.active}
              onValueChange={(v) => setForm((f) => ({ ...f, active: v }))}
              size="sm"
            >
              {t('org.active')}
            </Switch>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('org.cancel')}
          </Button>
          <Button
            color="primary"
            isDisabled={!form.name.trim() || !!typeProblem}
            isLoading={saving}
            onPress={save}
          >
            {t('org.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
