'use client';
import { confirmAction } from '@/components/ui/confirm';
import React, { useEffect, useRef, useState } from 'react';
import {
  Button,
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Textarea
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { Magicpen } from 'iconsax-react';
import {
  CompanyLeaveType,
  errorMessage,
  listCompanyLeaveTypes
} from '@/features/employees/api/management';
import { listJobTypes, JobType } from '@/features/overtime/api/jobTypes';
import { scheduleOverview, Schedule } from '@/features/schedule/api/schedules';
import {
  Policy,
  PolicyDraft,
  savePolicy
} from '@/features/policies/api/policies';
import PolicyDocument from '@/features/policies/components/PolicyDocument';
import { useI18n } from '@/lib/i18n/LanguageProvider';

type RuleBlock = 'leave' | 'overtime' | 'schedules';

/** The company's current rules as Markdown tables, so a policy can quote them without retyping. */
async function ruleTable(
  kind: RuleBlock,
  t: (k: string, p?: any) => string
): Promise<string> {
  if (kind === 'leave') {
    const list: CompanyLeaveType[] =
      (await listCompanyLeaveTypes()).data?.payload || [];
    const rows = list
      .filter((l) => l.enabled)
      .map(
        (l) =>
          `| ${l.name} | ${l.defaultBalanceDay} | ${(
            l.description || ''
          ).replace(/\|/g, '/')} |`
      );
    return [
      `| ${t('pol.col.leaveType')} | ${t('pol.col.daysYear')} | ${t(
        'pol.col.notes'
      )} |`,
      '| --- | --- | --- |',
      ...rows
    ].join('\n');
  }
  if (kind === 'overtime') {
    const list: JobType[] = (await listJobTypes()).data?.payload || [];
    const rows = list.map(
      (j) => `| ${j.name} | ${j.monthlyLimitHours} h | ${j.weekendMaxHours} h |`
    );
    return [
      `| ${t('pol.col.jobType')} | ${t('pol.col.otMonth')} | ${t(
        'pol.col.otWeekend'
      )} |`,
      '| --- | --- | --- |',
      ...rows
    ].join('\n');
  }
  const ov = (await scheduleOverview()).data?.payload;
  const rows = (ov?.schedules || []).map(
    (s: Schedule) =>
      `| ${s.startWorkTime} – ${s.endWorkTime} | ${
        s.kindName?.trim() || t(`attops.type.${s.workType || 'FULL_TIME'}`)
      } | ${s.isDefault ? t('pol.yes') : ''} |`
  );
  return [
    `| ${t('pol.col.hours')} | ${t('pol.col.kind')} | ${t(
      'pol.col.default'
    )} |`,
    '| --- | --- | --- |',
    ...rows
  ].join('\n');
}

/** Ready-made starting points; each pulls in the matching rules table. */
const TEMPLATES: { key: string; rules?: RuleBlock }[] = [
  { key: 'blank' },
  { key: 'leave', rules: 'leave' },
  { key: 'overtime', rules: 'overtime' },
  { key: 'attendance', rules: 'schedules' },
  { key: 'conduct' }
];

const EMPTY: PolicyDraft = {
  title: '',
  category: '',
  summary: '',
  content: '',
  effectiveDate: null,
  status: 'DRAFT'
};

/** Write or edit a policy: fields and Markdown on the left, the finished document on the right. */
export default function PolicyEditor({
  value,
  onClose,
  onSaved
}: {
  value: Policy | 'new' | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [d, setD] = useState<PolicyDraft>(EMPTY);
  const [saving, setSaving] = useState<'DRAFT' | 'PUBLISHED' | null>(null);
  const [view, setView] = useState<'write' | 'preview'>('write');
  const area = useRef<HTMLTextAreaElement>(null);
  const editing = value && value !== 'new' ? value : null;

  useEffect(() => {
    if (!value) return;
    setD(editing ? { ...editing } : EMPTY);
    setView('write');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const set = (patch: Partial<PolicyDraft>) =>
    setD((x) => ({ ...x, ...patch }));

  /** Wraps the selection (or inserts at the cursor) and keeps the cursor after the change. */
  const apply = (before: string, after = '', block = false) => {
    const el = area.current;
    const text = d.content || '';
    const s = el?.selectionStart ?? text.length;
    const e = el?.selectionEnd ?? text.length;
    let pre = text.slice(0, s);
    if (block && pre && !pre.endsWith('\n')) pre += '\n';
    const mid = text.slice(s, e);
    const next = pre + before + mid + after + text.slice(e);
    set({ content: next });
    requestAnimationFrame(() => {
      el?.focus();
      const pos = pre.length + before.length + mid.length + after.length;
      el?.setSelectionRange(pos, pos);
    });
  };

  const insertRules = async (kind: RuleBlock) => {
    try {
      apply('\n' + (await ruleTable(kind, t)) + '\n', '', true);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const applyTemplate = async (key: string) => {
    const tpl = TEMPLATES.find((x) => x.key === key);
    if (!tpl || key === 'blank') return set({ content: '' });
    if (d.content.trim() && !(await confirmAction(t('pol.replaceConfirm'))))
      return;
    let body = t(`pol.tpl.${key}.body`);
    if (tpl.rules) {
      try {
        body = body.replace('{rules}', await ruleTable(tpl.rules, t));
      } catch {
        body = body.replace('{rules}', '');
      }
    }
    set({
      content: body,
      title: d.title || t(`pol.tpl.${key}.title`),
      category: d.category || t(`pol.tpl.${key}.category`)
    });
  };

  const save = async (status: 'DRAFT' | 'PUBLISHED') => {
    setSaving(status);
    try {
      await savePolicy({ ...d, id: editing?.id, status });
      toast.success(
        status === 'PUBLISHED' ? t('pol.published') : t('pol.savedDraft')
      );
      onSaved();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(null);
    }
  };

  const tools: { label: string; title: string; run: () => void }[] = [
    { label: 'H1', title: t('pol.tool.h1'), run: () => apply('# ', '', true) },
    { label: 'H2', title: t('pol.tool.h2'), run: () => apply('## ', '', true) },
    { label: 'B', title: t('pol.tool.bold'), run: () => apply('**', '**') },
    { label: 'I', title: t('pol.tool.italic'), run: () => apply('*', '*') },
    {
      label: '•',
      title: t('pol.tool.bullets'),
      run: () => apply('- ', '', true)
    },
    {
      label: '1.',
      title: t('pol.tool.numbers'),
      run: () => apply('1. ', '', true)
    },
    { label: '❝', title: t('pol.tool.note'), run: () => apply('> ', '', true) },
    {
      label: '—',
      title: t('pol.tool.divider'),
      run: () => apply('\n---\n', '', true)
    }
  ];

  return (
    <Modal
      isOpen={!!value}
      onOpenChange={(o) => !o && onClose()}
      size="full"
      scrollBehavior="inside"
      classNames={{ base: 'bg-gray-50 dark:bg-gray-950' }}
    >
      <ModalContent>
        <ModalHeader className="flex flex-wrap items-center gap-3 border-b border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
          <span>{editing ? t('pol.editTitle') : t('pol.new')}</span>
          {editing && (
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                editing.status === 'PUBLISHED'
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {t(`pol.status.${editing.status}`)}
            </span>
          )}
          <div className="ml-auto mr-8 flex rounded-lg bg-gray-100 p-0.5 text-sm font-normal dark:bg-gray-800 lg:!hidden">
            {(['write', 'preview'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setView(v)}
                className={`rounded-md px-3 py-1 ${
                  view === v
                    ? 'bg-white shadow-sm dark:bg-gray-700'
                    : 'text-gray-500'
                }`}
              >
                {t(`pol.view.${v}`)}
              </button>
            ))}
          </div>
        </ModalHeader>
        <ModalBody className="p-0">
          <div className="grid h-full lg:grid-cols-2">
            <div
              className={`space-y-3 overflow-y-auto border-r border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-gray-900 ${
                view === 'preview' ? 'hidden lg:block' : ''
              }`}
            >
              <Input
                label={t('pol.title')}
                value={d.title}
                onValueChange={(v) => set({ title: v })}
                isRequired
                variant="bordered"
                maxLength={150}
              />
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label={t('pol.category')}
                  placeholder={t('pol.categoryPlaceholder')}
                  value={d.category || ''}
                  onValueChange={(v) => set({ category: v })}
                  variant="bordered"
                  maxLength={60}
                />
                <Input
                  type="date"
                  label={t('pol.effective')}
                  value={d.effectiveDate || ''}
                  onValueChange={(v) => set({ effectiveDate: v || null })}
                  variant="bordered"
                />
              </div>
              <Textarea
                label={t('pol.summary')}
                placeholder={t('pol.summaryPlaceholder')}
                value={d.summary || ''}
                onValueChange={(v) => set({ summary: v })}
                variant="bordered"
                minRows={2}
                maxLength={300}
              />
              <div className="rounded-xl border border-gray-200 dark:border-gray-700">
                <div className="flex flex-wrap items-center gap-1 border-b border-gray-100 px-2 py-1.5 dark:border-gray-800">
                  {tools.map((b) => (
                    <button
                      key={b.label}
                      type="button"
                      title={b.title}
                      aria-label={b.title}
                      onClick={b.run}
                      className="min-w-[32px] rounded-md px-2 py-1 text-sm font-semibold text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-gray-800"
                    >
                      {b.label}
                    </button>
                  ))}
                  <div className="ml-auto flex gap-1">
                    <Dropdown>
                      <DropdownTrigger>
                        <Button
                          size="sm"
                          variant="flat"
                          startContent={
                            <Magicpen size={14} color="currentColor" />
                          }
                        >
                          {t('pol.insertRules')}
                        </Button>
                      </DropdownTrigger>
                      <DropdownMenu
                        aria-label={t('pol.insertRules')}
                        onAction={(k) => insertRules(k as RuleBlock)}
                      >
                        <DropdownItem
                          key="leave"
                          description={t('pol.rules.leaveHint')}
                        >
                          {t('pol.rules.leave')}
                        </DropdownItem>
                        <DropdownItem
                          key="overtime"
                          description={t('pol.rules.overtimeHint')}
                        >
                          {t('pol.rules.overtime')}
                        </DropdownItem>
                        <DropdownItem
                          key="schedules"
                          description={t('pol.rules.schedulesHint')}
                        >
                          {t('pol.rules.schedules')}
                        </DropdownItem>
                      </DropdownMenu>
                    </Dropdown>
                    <Dropdown>
                      <DropdownTrigger>
                        <Button size="sm" variant="flat">
                          {t('pol.template')}
                        </Button>
                      </DropdownTrigger>
                      <DropdownMenu
                        aria-label={t('pol.template')}
                        onAction={(k) => applyTemplate(String(k))}
                      >
                        {TEMPLATES.map((x) => (
                          <DropdownItem key={x.key}>
                            {t(`pol.tpl.${x.key}.title`)}
                          </DropdownItem>
                        ))}
                      </DropdownMenu>
                    </Dropdown>
                  </div>
                </div>
                <textarea
                  ref={area}
                  value={d.content}
                  onChange={(e) => set({ content: e.target.value })}
                  placeholder={t('pol.contentPlaceholder')}
                  className="min-h-[46vh] w-full resize-y bg-transparent px-4 py-3 font-mono text-sm leading-6 outline-none"
                  spellCheck
                />
              </div>
              <p className="text-xs text-gray-500">{t('pol.formatHint')}</p>
            </div>
            <div
              className={`overflow-y-auto p-6 ${
                view === 'write' ? 'hidden lg:block' : ''
              }`}
            >
              <p className="mb-3 text-center text-xs uppercase tracking-wide text-gray-400">
                {t('pol.preview')}
              </p>
              <PolicyDocument
                policy={{
                  ...d,
                  version: editing?.version || 0,
                  updatedAt: editing?.updatedAt || null,
                  updatedBy: editing?.updatedBy || null,
                  status: d.status
                }}
              />
            </div>
          </div>
        </ModalBody>
        <ModalFooter className="border-t border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
          <Button variant="light" onPress={onClose}>
            {t('pol.cancel')}
          </Button>
          <Button
            variant="flat"
            isLoading={saving === 'DRAFT'}
            isDisabled={!d.title.trim() || !!saving}
            onPress={() => save('DRAFT')}
          >
            {editing?.status === 'PUBLISHED'
              ? t('pol.unpublish')
              : t('pol.saveDraft')}
          </Button>
          <Button
            color="primary"
            className="bg-indigo-600"
            isLoading={saving === 'PUBLISHED'}
            isDisabled={!d.title.trim() || !d.content.trim() || !!saving}
            onPress={() => save('PUBLISHED')}
          >
            {editing?.status === 'PUBLISHED'
              ? t('pol.publishChanges')
              : t('pol.publish')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
