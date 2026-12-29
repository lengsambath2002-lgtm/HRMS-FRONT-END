'use client';
import { confirmAction } from '@/components/ui/confirm';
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
  Tab,
  Tabs,
  Textarea
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { errorMessage } from '@/features/employees/api/management';
import {
  Assignment,
  AssignmentHistory,
  assignmentHistory,
  CareerGrade,
  CHANGE_TYPES,
  changeAssignment,
  data,
  EMPLOYMENT_TYPES,
  endAssignment,
  JobLevel,
  listCareerGrades,
  listJobLevels,
  listPositions,
  OrgUnit,
  Person,
  Position,
  pretty
} from '@/features/org/api/org';
import {
  PersonAvatar,
  PersonPicker,
  UnitPicker
} from '@/features/org/components/common';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { Skeleton } from '@/components/ui/skeleton';
import { FormSkeleton } from '@/components/ui/skeletons';

const CHANGE_COLORS: Record<string, string> = {
  HIRE: 'bg-success-soft text-success-text',
  TRANSFER: 'bg-info-soft text-info-text',
  PROMOTION:
    'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
  DEMOTION: 'bg-danger-soft text-danger-text',
  REASSIGNMENT: 'bg-warning-soft text-warning-text',
  ADDITIONAL: 'bg-teal-50 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300',
  UPDATE: 'bg-neutral-soft text-neutral-text',
  END: 'bg-neutral-soft text-neutral-text'
};

const today = () => new Date().toISOString().slice(0, 10);

/** An employee's place in the organization: change it (transfer, promotion...) and see the history. */
export default function AssignmentDialog({
  userId,
  onClose,
  units,
  people,
  onSaved
}: {
  userId: number | null;
  onClose: () => void;
  units: OrgUnit[];
  people: Person[];
  onSaved?: () => void;
}) {
  const { t } = useI18n();
  const employmentLabel = (code: string) => {
    const k = `org.employment.${code}`;
    const v = t(k);
    return v === k ? pretty(code) : v;
  };
  const [history, setHistory] = useState<AssignmentHistory | null>(null);
  const [levels, setLevels] = useState<JobLevel[]>([]);
  const [grades, setGrades] = useState<CareerGrade[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [tab, setTab] = useState('change');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Record<string, any>>({});

  const person = people.find((p) => p.id === userId);
  const current: Assignment | undefined =
    history?.current.find((a) => a.primary) || history?.current[0];

  useEffect(() => {
    if (!userId) return;
    setHistory(null);
    setTab('change');
    Promise.all([
      assignmentHistory(userId),
      listJobLevels(),
      listCareerGrades(),
      listPositions()
    ])
      .then(([h, l, g, p]) => {
        const hist = data<AssignmentHistory>(h);
        setHistory(hist);
        setLevels(data<JobLevel[]>(l) || []);
        setGrades(data<CareerGrade[]>(g) || []);
        setPositions(data<Position[]>(p) || []);
        const cur = hist.current.find((a) => a.primary) || hist.current[0];
        setForm({
          unitId: cur?.unitId ?? person?.unitId ?? null,
          positionId: cur?.positionId ?? null,
          jobLevelId: cur?.jobLevelId ?? null,
          careerGradeId: cur?.careerGradeId ?? null,
          reportingManagerId: cur?.reportingManagerId ?? null,
          employmentType: cur?.employmentType || 'FULL_TIME',
          effectiveDate: today(),
          changeType: '',
          reason: '',
          primary: true
        });
      })
      .catch((e) =>
        toast.error(errorMessage(e, t('empxOrgset.loadAssignmentFailed')))
      );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  const unitPositions = useMemo(
    () =>
      positions.filter(
        (p) =>
          p.active &&
          (!form.unitId || p.unitId === form.unitId || p.unitId === null)
      ),
    [positions, form.unitId]
  );

  const set = (k: string, v: any) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    if (!userId) return;
    setSaving(true);
    try {
      const body: Record<string, any> = { ...form };
      if (!body.changeType) delete body.changeType;
      // a new unit without a chosen manager means: report to the unit head
      if (
        form.primary &&
        current &&
        form.unitId !== current.unitId &&
        form.reportingManagerId === current.reportingManagerId
      ) {
        delete body.reportingManagerId;
      }
      const res = await changeAssignment(userId, body);
      setHistory(data<AssignmentHistory>(res));
      toast.success(
        form.primary
          ? t('empxOrgset.assignmentChanged')
          : t('empxOrgset.extraAdded')
      );
      setTab('history');
      onSaved?.();
    } catch (e) {
      toast.error(errorMessage(e, t('empxOrgset.saveFailed')));
    } finally {
      setSaving(false);
    }
  };

  const end = async (a: Assignment) => {
    if (!(await confirmAction(t('org.endConfirm')))) return;
    try {
      const res = await endAssignment(a.id, today());
      setHistory(data<AssignmentHistory>(res));
      onSaved?.();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      isOpen={!!userId}
      onOpenChange={(o) => !o && onClose()}
      size="3xl"
      placement="auto"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="flex items-center gap-3">
          <PersonAvatar
            name={history?.user.name || person?.name}
            photo={person?.photo}
            size={40}
          />
          <div className="min-w-0">
            <p className="break-words text-lg">
              {history?.user.name || person?.name}
            </p>
            <p className="break-words text-xs font-normal text-muted-foreground">
              {current
                ? [current.positionTitle, current.unitPath]
                    .filter(Boolean)
                    .join(' · ')
                : person?.unitPath || t('org.notInUnitYet')}
            </p>
          </div>
        </ModalHeader>
        <ModalBody>
          {!history ? (
            // the tab row, then the form
            <div className="space-y-5">
              <div className="flex gap-5">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-5 w-24" />
                ))}
              </div>
              <FormSkeleton fields={4} buttons={false} />
            </div>
          ) : (
            <Tabs
              selectedKey={tab}
              onSelectionChange={(k) => setTab(String(k))}
              variant="underlined"
              color="primary"
            >
              <Tab key="change" title={t('org.change_')}>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <UnitPicker
                      units={units}
                      value={form.unitId}
                      onChange={(v) => set('unitId', v)}
                      label={t('org.unit')}
                      isRequired
                    />
                  </div>
                  <Select
                    label={t('org.position')}
                    selectedKeys={
                      form.positionId ? [String(form.positionId)] : []
                    }
                    onChange={(e) => {
                      const id = e.target.value ? Number(e.target.value) : null;
                      const p = positions.find((x) => x.id === id);
                      setForm((f) => ({
                        ...f,
                        positionId: id,
                        jobLevelId: p?.jobLevelId ?? f.jobLevelId,
                        careerGradeId: p?.careerGradeId ?? f.careerGradeId
                      }));
                    }}
                    description={
                      form.positionId
                        ? (() => {
                            const p = positions.find(
                              (x) => x.id === form.positionId
                            );
                            return p
                              ? t('org.filledOf', {
                                  f: p.filled,
                                  h: p.headcount
                                })
                              : undefined;
                          })()
                        : t('org.optional')
                    }
                  >
                    {unitPositions.map((p) => (
                      <SelectItem key={String(p.id)} textValue={p.title}>
                        {p.title}
                        <span className="ml-2 text-xs text-muted-foreground">
                          {p.vacancies > 0
                            ? t('org.openN', { n: p.vacancies })
                            : t('org.full')}
                        </span>
                      </SelectItem>
                    ))}
                  </Select>
                  <Select
                    label={t('org.employmentType')}
                    selectedKeys={
                      form.employmentType ? [form.employmentType] : []
                    }
                    onChange={(e) =>
                      set('employmentType', e.target.value || null)
                    }
                  >
                    {EMPLOYMENT_TYPES.map((et) => (
                      <SelectItem key={et}>{employmentLabel(et)}</SelectItem>
                    ))}
                  </Select>
                  <Select
                    label={t('org.jobLevel')}
                    selectedKeys={
                      form.jobLevelId ? [String(form.jobLevelId)] : []
                    }
                    onChange={(e) =>
                      set(
                        'jobLevelId',
                        e.target.value ? Number(e.target.value) : null
                      )
                    }
                  >
                    {levels
                      .filter((l) => l.active)
                      .map((l) => (
                        <SelectItem key={String(l.id)}>{l.name}</SelectItem>
                      ))}
                  </Select>
                  <Select
                    label={t('org.careerGrade')}
                    selectedKeys={
                      form.careerGradeId ? [String(form.careerGradeId)] : []
                    }
                    onChange={(e) =>
                      set(
                        'careerGradeId',
                        e.target.value ? Number(e.target.value) : null
                      )
                    }
                  >
                    {grades
                      .filter((g) => g.active)
                      .map((g) => (
                        <SelectItem
                          key={String(g.id)}
                          textValue={`${g.name} (${g.code})`}
                        >
                          {g.name}{' '}
                          <span className="text-xs text-muted-foreground">
                            {g.code} ·{' '}
                            {g.track === 'MANAGEMENT'
                              ? t('org.management')
                              : t('org.individual')}
                          </span>
                        </SelectItem>
                      ))}
                  </Select>
                  <div className="sm:col-span-2">
                    <PersonPicker
                      label={t('org.reportsTo')}
                      placeholder={t('org.reportsToEmpty')}
                      people={people}
                      excludeIds={userId ? [userId] : []}
                      value={form.reportingManagerId}
                      onChange={(v) => set('reportingManagerId', v)}
                    />
                  </div>
                  <Input
                    type="date"
                    label={t('org.effectiveFrom')}
                    value={form.effectiveDate || ''}
                    onChange={(e) => set('effectiveDate', e.target.value)}
                  />
                  <Select
                    label={t('org.kindOfChange')}
                    selectedKeys={form.changeType ? [form.changeType] : []}
                    onChange={(e) => set('changeType', e.target.value)}
                    description={t('org.kindAuto')}
                  >
                    {CHANGE_TYPES.map((ct) => (
                      <SelectItem key={ct}>{t(`org.change.${ct}`)}</SelectItem>
                    ))}
                  </Select>
                  <Textarea
                    className="sm:col-span-2"
                    label={t('org.reason')}
                    minRows={2}
                    value={form.reason || ''}
                    onChange={(e) => set('reason', e.target.value)}
                  />
                  <Switch
                    color="success"
                    className="sm:col-span-2"
                    size="sm"
                    isSelected={!form.primary}
                    onValueChange={(v) => set('primary', !v)}
                  >
                    <span className="text-sm">{t('org.extraAssignment')}</span>
                  </Switch>
                </div>
              </Tab>
              <Tab
                key="history"
                title={t('org.history', { n: history.history.length })}
              >
                <ol className="relative ml-3 border-l border-border">
                  {history.history.map((a) => {
                    const isCurrent = history.current.some(
                      (c) => c.id === a.id
                    );
                    return (
                      <li key={a.id} className="mb-5 ml-5">
                        <span
                          aria-hidden
                          className={`absolute -left-[7px] mt-1.5 h-3.5 w-3.5 rounded-full border-2 border-background ${
                            isCurrent
                              ? 'bg-primary'
                              : 'bg-gray-300 dark:bg-gray-600'
                          }`}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              CHANGE_COLORS[a.changeType || 'UPDATE']
                            }`}
                          >
                            {t(`org.change.${a.changeType || 'UPDATE'}`)}
                          </span>
                          {!a.primary && (
                            <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs text-teal-700 dark:bg-teal-500/15 dark:text-teal-300">
                              {t('org.extra')}
                            </span>
                          )}
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {a.startDate} → {a.endDate || t('org.now')}
                          </span>
                          {isCurrent && !a.primary && (
                            <Button
                              size="sm"
                              variant="light"
                              color="danger"
                              className="h-10 min-w-0 px-3 sm:h-8"
                              onPress={() => end(a)}
                            >
                              {t('org.end')}
                            </Button>
                          )}
                        </div>
                        <p className="mt-1 break-words text-sm font-medium text-foreground">
                          {[a.positionTitle, a.unitName]
                            .filter(Boolean)
                            .join(' · ') || t('org.noUnit')}
                        </p>
                        <p className="break-words text-xs text-muted-foreground">
                          {[
                            a.unitPath,
                            a.jobLevelName &&
                              t('org.levelIs', { name: a.jobLevelName }),
                            a.careerGradeName &&
                              t('org.gradeIs', { name: a.careerGradeName }),
                            a.reportingManagerName &&
                              t('org.reportsToName', {
                                name: a.reportingManagerName
                              }),
                            a.employmentType &&
                              employmentLabel(a.employmentType)
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        {a.reason && (
                          <p className="mt-0.5 break-words text-xs italic text-muted-foreground">
                            “{a.reason}”
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </Tab>
            </Tabs>
          )}
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose}>
            {t('org.close')}
          </Button>
          {tab === 'change' && history && (
            <Button
              color="primary"
              isLoading={saving}
              isDisabled={!form.unitId}
              onPress={save}
            >
              {t('org.saveChange')}
            </Button>
          )}
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
