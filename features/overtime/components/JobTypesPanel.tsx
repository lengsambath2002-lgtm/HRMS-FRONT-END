'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Button,
  Checkbox,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Select,
  SelectItem
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Briefcase, Edit2, People, Star1, Trash } from 'iconsax-react';
import { errorMessage } from '@/features/employees/api/management';
import {
  assignJobType,
  deleteJobType,
  JobType,
  JobTypePerson,
  makeDefaultJobType,
  saveJobType
} from '@/features/overtime/api/jobTypes';
import { PersonAvatar } from '@/features/org/components/common';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { ListSkeleton, StatCardsSkeleton } from '@/components/ui/skeletons';

/** The company's job types as cards: monthly overtime limit, weekend/holiday maximum, headcount. */
export function JobTypesGrid({
  types,
  onEdit,
  onChanged,
  onShowPeople
}: {
  types: JobType[] | null;
  onEdit: (t: JobType) => void;
  onChanged: (list: JobType[]) => void;
  onShowPeople: (code: string) => void;
}) {
  const { t } = useI18n();
  if (!types)
    return (
      <StatCardsSkeleton
        count={3}
        className="gap-4 md:grid-cols-2 xl:grid-cols-3"
      />
    );

  const makeDefault = async (j: JobType) => {
    try {
      const r = await makeDefaultJobType(j.id);
      onChanged(r.data.payload);
      toast.success(t('jtypes.defaultSet', { name: j.name }));
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const remove = async (j: JobType) => {
    if (!(await confirmAction(t('jtypes.deleteConfirm', { name: j.name }))))
      return;
    try {
      const r = await deleteJobType(j.id);
      onChanged(r.data.payload);
      toast.success(t('jtypes.deleted', { name: j.name }));
    } catch (e) {
      toast.error(errorMessage(e), { duration: 6000 });
    }
  };

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {types.map((j) => (
        <div
          key={j.id}
          className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-500/15">
                <Briefcase size={20} variant="Bold" color="#D97706" />
              </span>
              <p className="truncate font-semibold text-slate-900 dark:text-white">
                {j.name}
              </p>
            </div>
            {j.isDefault && (
              <span className="flex shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                <Star1 size={12} variant="Bold" color="currentColor" />{' '}
                {t('jtypes.default')}
              </span>
            )}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-gray-800/60">
              <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                {t('jtypes.hours', { n: j.monthlyLimitHours })}
              </p>
              <p className="text-xs text-slate-500 dark:text-gray-400">
                {t('jtypes.perMonth')}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-gray-800/60">
              <p className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
                {t('jtypes.hours', { n: j.weekendMaxHours })}
              </p>
              <p className="text-xs text-slate-500 dark:text-gray-400">
                {t('jtypes.weekendMax')}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="mt-3 flex items-center gap-1.5 text-sm text-slate-600 hover:text-indigo-600 dark:text-gray-300"
            onClick={() => onShowPeople(j.code)}
          >
            <People size={16} color="currentColor" />{' '}
            {j.people === 1
              ? t('jtypes.peopleOne')
              : t('jtypes.peopleCount', { n: j.people })}
          </button>
          <div className="mt-3 flex items-center gap-1 border-t border-slate-100 pt-3 dark:border-gray-800">
            <Button
              size="sm"
              variant="light"
              startContent={<Edit2 size={14} color="currentColor" />}
              onPress={() => onEdit(j)}
            >
              {t('jtypes.edit')}
            </Button>
            {!j.isDefault && (
              <Button
                size="sm"
                variant="light"
                startContent={<Star1 size={14} color="currentColor" />}
                onPress={() => makeDefault(j)}
              >
                {t('jtypes.makeDefault')}
              </Button>
            )}
            {!j.isDefault && (
              <Button
                size="sm"
                variant="light"
                color="danger"
                isIconOnly
                className="ml-auto"
                aria-label={t('jtypes.delete')}
                onPress={() => remove(j)}
              >
                <Trash size={16} color="currentColor" />
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Add or edit a job type. When the monthly limit changes, HR may apply it to months already started. */
export function JobTypeDialog({
  value,
  onClose,
  onSaved
}: {
  value: JobType | 'new' | null;
  onClose: () => void;
  onSaved: (list: JobType[]) => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [limit, setLimit] = useState('');
  const [weekend, setWeekend] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [applyNow, setApplyNow] = useState(true);
  const [saving, setSaving] = useState(false);
  const editing = value && value !== 'new' ? value : null;

  useEffect(() => {
    if (!value) return;
    setName(editing?.name || '');
    setLimit(editing ? String(editing.monthlyLimitHours) : '20');
    setWeekend(editing ? String(editing.weekendMaxHours) : '5');
    setIsDefault(!!editing?.isDefault);
    setApplyNow(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const nLimit = Number(limit),
    nWeekend = Number(weekend);
  const valid =
    name.trim() &&
    limit !== '' &&
    !isNaN(nLimit) &&
    nLimit >= 0 &&
    nLimit <= 300 &&
    weekend !== '' &&
    !isNaN(nWeekend) &&
    nWeekend >= 0 &&
    nWeekend <= 24;
  const limitChanged = !!editing && nLimit !== editing.monthlyLimitHours;

  const save = async () => {
    setSaving(true);
    try {
      const r = await saveJobType({
        id: editing?.id,
        name: name.trim(),
        monthlyLimitHours: nLimit,
        weekendMaxHours: nWeekend,
        isDefault,
        applyToCurrent: limitChanged && applyNow
      });
      onSaved(r.data.payload);
      toast.success(
        editing ? t('jtypes.saved', { name }) : t('jtypes.added', { name })
      );
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={!!value} onOpenChange={(o) => !o && onClose()}>
      <ModalContent>
        <ModalHeader>
          {editing ? t('jtypes.editTitle') : t('jtypes.add')}
        </ModalHeader>
        <ModalBody className="gap-3">
          <Input
            label={t('jtypes.name')}
            placeholder={t('jtypes.namePlaceholder')}
            value={name}
            onValueChange={setName}
            isRequired
            variant="bordered"
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="number"
              label={t('jtypes.monthlyLimit')}
              value={limit}
              onValueChange={setLimit}
              variant="bordered"
              endContent={<span className="text-xs text-slate-400">h</span>}
            />
            <Input
              type="number"
              label={t('jtypes.weekendMax')}
              value={weekend}
              onValueChange={setWeekend}
              variant="bordered"
              endContent={<span className="text-xs text-slate-400">h</span>}
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            {t('jtypes.rulesHint')}
          </p>
          {!editing?.isDefault && (
            <Checkbox
              size="sm"
              isSelected={isDefault}
              onValueChange={setIsDefault}
            >
              {t('jtypes.setDefault')}
            </Checkbox>
          )}
          {limitChanged && (
            <Checkbox
              size="sm"
              isSelected={applyNow}
              onValueChange={setApplyNow}
            >
              {t('jtypes.applyNow')}
            </Checkbox>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('jtypes.cancel')}
          </Button>
          <Button
            color="primary"
            className="bg-indigo-600"
            isLoading={saving}
            isDisabled={!valid}
            onPress={save}
          >
            {t('jtypes.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

/** Who has which job type, with a per-row change and a bulk move. */
export function JobTypePeopleTable({
  people,
  types,
  search,
  unitCode,
  typeFilter,
  onChanged
}: {
  people: JobTypePerson[] | null;
  types: JobType[];
  search: string;
  unitCode: string;
  typeFilter: string;
  onChanged: () => void;
}) {
  const { t } = useI18n();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [target, setTarget] = useState('');
  const [saving, setSaving] = useState(false);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (people || []).filter(
      (p) =>
        (!q ||
          [p.name, p.loginId, p.position, p.unitName].some(
            (v) => v?.toLowerCase().includes(q)
          )) &&
        (!unitCode || p.unitCode === unitCode) &&
        (!typeFilter || p.jobType === typeFilter)
    );
  }, [people, search, unitCode, typeFilter]);
  useEffect(() => setPicked(new Set()), [search, unitCode, typeFilter]);

  const apply = async (code: string, ids: number[]) => {
    setSaving(true);
    try {
      await assignJobType(code, ids);
      toast.success(t('jtypes.moved', { n: ids.length }));
      setPicked(new Set());
      setTarget('');
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (!people) return <ListSkeleton rows={6} columns={4} />;
  const allPicked = shown.length > 0 && shown.every((p) => picked.has(p.id));
  const typeItems = types.map((j) => ({ key: j.code, text: j.name }));

  return (
    <div className="space-y-3">
      {picked.size > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-indigo-50 px-4 py-2.5 dark:bg-indigo-500/15">
          <span className="text-sm font-medium text-indigo-800 dark:text-indigo-200">
            {t('jtypes.selected', { n: picked.size })}
          </span>
          <Select
            size="sm"
            aria-label={t('jtypes.moveTo')}
            placeholder={t('jtypes.moveTo')}
            className="w-56"
            selectedKeys={target ? new Set([target]) : new Set()}
            onSelectionChange={(k) => setTarget(String(Array.from(k)[0] ?? ''))}
            items={typeItems}
          >
            {(o) => <SelectItem key={o.key}>{o.text}</SelectItem>}
          </Select>
          <Button
            size="sm"
            color="primary"
            className="bg-indigo-600"
            isDisabled={!target}
            isLoading={saving}
            onPress={() => apply(target, Array.from(picked))}
          >
            {t('jtypes.apply')}
          </Button>
        </div>
      )}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-gray-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500 dark:bg-gray-800/60 dark:text-gray-400">
            <tr>
              <th className="w-10 px-4 py-2.5">
                <Checkbox
                  size="sm"
                  aria-label={t('jtypes.selectAll')}
                  isSelected={allPicked}
                  onValueChange={(v) =>
                    setPicked(v ? new Set(shown.map((p) => p.id)) : new Set())
                  }
                />
              </th>
              <th className="px-2 py-2.5 font-medium">{t('jtypes.person')}</th>
              <th className="px-4 py-2.5 font-medium">{t('jtypes.unit')}</th>
              <th className="px-4 py-2.5 font-medium">{t('jtypes.jobType')}</th>
            </tr>
          </thead>
          <tbody>
            {!shown.length ? (
              <tr>
                <td colSpan={4} className="py-12 text-center text-slate-400">
                  {t('jtypes.noPeople')}
                </td>
              </tr>
            ) : (
              shown.map((p) => (
                <tr
                  key={p.id}
                  className="border-t border-slate-100 dark:border-gray-800"
                >
                  <td className="px-4 py-2.5">
                    <Checkbox
                      size="sm"
                      aria-label={p.name}
                      isSelected={picked.has(p.id)}
                      onValueChange={(v) =>
                        setPicked((s) => {
                          const n = new Set(s);
                          v ? n.add(p.id) : n.delete(p.id);
                          return n;
                        })
                      }
                    />
                  </td>
                  <td className="px-2 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <PersonAvatar name={p.name} photo={p.photo} size={30} />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900 dark:text-white">
                          {p.name}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-gray-400">
                          {p.position || p.loginId}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 dark:text-gray-300">
                    {p.unitName || '—'}
                  </td>
                  <td className="px-4 py-2.5">
                    <Select
                      size="sm"
                      variant="bordered"
                      aria-label={t('jtypes.jobType')}
                      className="w-56"
                      selectedKeys={new Set([p.jobType])}
                      onSelectionChange={(k) => {
                        const code = String(Array.from(k)[0] ?? '');
                        if (code && code !== p.jobType) apply(code, [p.id]);
                      }}
                      items={typeItems}
                    >
                      {(o) => <SelectItem key={o.key}>{o.text}</SelectItem>}
                    </Select>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
