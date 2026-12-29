'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useMemo, useState } from 'react';
import {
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
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/empty-state';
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
        <Card key={j.id} className="flex flex-col p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <Briefcase size={20} variant="Bold" color="currentColor" />
              </span>
              <p className="min-w-0 break-words font-semibold text-foreground">
                {j.name}
              </p>
            </div>
            {j.isDefault && (
              <Badge
                tone="brand"
                icon={<Star1 size={12} variant="Bold" color="currentColor" />}
              >
                {t('jtypes.default')}
              </Badge>
            )}
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-white/5">
              <dd className="text-lg font-semibold tabular-nums text-foreground">
                {t('jtypes.hours', { n: j.monthlyLimitHours })}
              </dd>
              <dt className="text-xs text-muted-foreground">
                {t('jtypes.perMonth')}
              </dt>
            </div>
            <div className="rounded-lg bg-gray-50 px-3 py-2 dark:bg-white/5">
              <dd className="text-lg font-semibold tabular-nums text-foreground">
                {t('jtypes.hours', { n: j.weekendMaxHours })}
              </dd>
              <dt className="text-xs text-muted-foreground">
                {t('jtypes.weekendMax')}
              </dt>
            </div>
          </dl>
          <Button
            variant="link"
            className="mt-3 self-start py-2 text-secondary-fg hover:text-primary-text"
            onClick={() => onShowPeople(j.code)}
          >
            <People size={16} color="currentColor" aria-hidden />
            {j.people === 1
              ? t('jtypes.peopleOne')
              : t('jtypes.peopleCount', { n: j.people })}
          </Button>
          <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <Button size="sm" variant="ghost" onClick={() => onEdit(j)}>
              <Edit2 size={16} color="currentColor" aria-hidden />
              {t('jtypes.edit')}
            </Button>
            {!j.isDefault && (
              <Button size="sm" variant="ghost" onClick={() => makeDefault(j)}>
                <Star1 size={16} color="currentColor" aria-hidden />
                {t('jtypes.makeDefault')}
              </Button>
            )}
            {!j.isDefault && (
              <IconButton
                variant="danger"
                className="ml-auto"
                label={t('jtypes.deleteAria', { name: j.name })}
                icon={<Trash size={18} color="currentColor" />}
                onClick={() => remove(j)}
              />
            )}
          </div>
        </Card>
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
    <Modal
      isOpen={!!value}
      onOpenChange={(o) => !o && onClose()}
      placement="auto"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="text-lg font-semibold">
          {editing ? t('jtypes.editTitle') : t('jtypes.add')}
        </ModalHeader>
        <ModalBody className="gap-4">
          <Input
            label={t('jtypes.name')}
            labelPlacement="outside"
            placeholder={t('jtypes.namePlaceholder')}
            value={name}
            onValueChange={setName}
            isRequired
            variant="bordered"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              type="number"
              label={t('jtypes.monthlyLimit')}
              value={limit}
              onValueChange={setLimit}
              variant="bordered"
              labelPlacement="outside"
              endContent={
                <span className="text-xs text-muted-foreground">
                  {t('jtypes.hourUnit')}
                </span>
              }
            />
            <Input
              type="number"
              label={t('jtypes.weekendMax')}
              value={weekend}
              onValueChange={setWeekend}
              variant="bordered"
              labelPlacement="outside"
              endContent={
                <span className="text-xs text-muted-foreground">
                  {t('jtypes.hourUnit')}
                </span>
              }
            />
          </div>
          <p className="text-xs text-muted-foreground">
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
          <Button variant="secondary" onClick={onClose}>
            {t('jtypes.cancel')}
          </Button>
          <Button loading={saving} disabled={!valid} onClick={save}>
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

  const togglePerson = (id: number, v: boolean) =>
    setPicked((s) => {
      const n = new Set(s);
      v ? n.add(id) : n.delete(id);
      return n;
    });
  const typeSelect = (p: JobTypePerson, className: string) => (
    <Select
      variant="bordered"
      aria-label={t('jtypes.jobType')}
      className={className}
      selectedKeys={new Set([p.jobType])}
      onSelectionChange={(k) => {
        const code = String(Array.from(k)[0] ?? '');
        if (code && code !== p.jobType) apply(code, [p.id]);
      }}
      items={typeItems}
    >
      {(o) => <SelectItem key={o.key}>{o.text}</SelectItem>}
    </Select>
  );
  const personCell = (p: JobTypePerson) => (
    <div className="flex min-w-0 items-center gap-3">
      <PersonAvatar name={p.name} photo={p.photo} size={32} />
      <div className="min-w-0">
        <p className="break-words font-medium text-foreground">{p.name}</p>
        <p className="break-words text-xs text-muted-foreground">
          {p.position || p.loginId}
        </p>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      {picked.size > 0 && (
        <div className="sticky top-0 z-sticky flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-primary-soft px-4 py-3">
          <span className="text-sm font-medium text-primary-text">
            {t('jtypes.selected', { n: picked.size })}
          </span>
          <Select
            variant="bordered"
            aria-label={t('jtypes.moveTo')}
            placeholder={t('jtypes.moveTo')}
            className="w-full sm:w-56"
            selectedKeys={target ? new Set([target]) : new Set()}
            onSelectionChange={(k) => setTarget(String(Array.from(k)[0] ?? ''))}
            items={typeItems}
          >
            {(o) => <SelectItem key={o.key}>{o.text}</SelectItem>}
          </Select>
          <Button
            disabled={!target}
            loading={saving}
            onClick={() => apply(target, Array.from(picked))}
          >
            {t('jtypes.apply')}
          </Button>
        </div>
      )}
      {!shown.length ? (
        <EmptyState
          icon={<People size={40} color="currentColor" />}
          title={t('jtypes.noPeople')}
        />
      ) : (
        <>
          {/* phones: one card per person, the job type picker inside it */}
          <div className="space-y-2 md:hidden">
            <div className="px-1">
              <Checkbox
                aria-label={t('jtypes.selectAll')}
                isSelected={allPicked}
                onValueChange={(v) =>
                  setPicked(v ? new Set(shown.map((p) => p.id)) : new Set())
                }
              >
                <span className="text-sm text-secondary-fg">
                  {t('jtypes.selectAll')}
                </span>
              </Checkbox>
            </div>
            <ul className="space-y-2">
              {shown.map((p) => (
                <li
                  key={p.id}
                  className={`rounded-2xl border p-4 ${
                    picked.has(p.id)
                      ? 'border-primary/40 bg-primary-soft'
                      : 'border-border bg-background'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <Checkbox
                      className="mt-1"
                      aria-label={t('jtypes.selectPerson', { name: p.name })}
                      isSelected={picked.has(p.id)}
                      onValueChange={(v) => togglePerson(p.id, v)}
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      {personCell(p)}
                      <p className="text-sm text-secondary-fg">
                        <span className="text-xs text-muted-foreground">
                          {t('jtypes.unit')}:{' '}
                        </span>
                        {p.unitName || '—'}
                      </p>
                      {typeSelect(p, 'w-full')}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* larger screens: a table */}
          <div className="hidden overflow-x-auto rounded-2xl border border-border bg-background md:block">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-[1]">
                <tr className="border-b border-border bg-gray-50 text-xs text-secondary-fg dark:bg-white/5 [&:lang(en)]:uppercase">
                  <th scope="col" className="w-10 px-4 py-3">
                    <Checkbox
                      aria-label={t('jtypes.selectAll')}
                      isSelected={allPicked}
                      onValueChange={(v) =>
                        setPicked(
                          v ? new Set(shown.map((p) => p.id)) : new Set()
                        )
                      }
                    />
                  </th>
                  <th scope="col" className="px-3 py-3 font-medium">
                    {t('jtypes.person')}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t('jtypes.unit')}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t('jtypes.jobType')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr
                    key={p.id}
                    className={`h-[52px] border-b border-border last:border-0 ${
                      picked.has(p.id) ? 'bg-primary-soft' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <Checkbox
                        aria-label={t('jtypes.selectPerson', { name: p.name })}
                        isSelected={picked.has(p.id)}
                        onValueChange={(v) => togglePerson(p.id, v)}
                      />
                    </td>
                    <td className="px-3 py-3">{personCell(p)}</td>
                    <td className="px-4 py-3 text-secondary-fg">
                      {p.unitName || '—'}
                    </td>
                    <td className="px-4 py-2">{typeSelect(p, 'w-56')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
