'use client';
/**
 * HR admins correct the start / end time (and type) of an overtime request before it is approved.
 * PUT /admin/overtime/{id} with { overTimeType, start_time: {hour, minute}, end_time: {hour, minute} };
 * the backend checks the rules (after work hours on weekdays, minimum and maximum length, type vs date).
 */
import React, { useEffect, useState } from 'react';
import {
  Button,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import toast from 'react-hot-toast';
import { updateOvertime } from '@/features/overtime/api/overTime';
import { errorMessage } from '@/features/employees/api/management';
import { useI18n } from '@/lib/i18n/LanguageProvider';

export type EditableOvertime = {
  id: number;
  name: string;
  overtimeDate?: string;
  startTime?: string;
  endTime?: string;
  overTimeType?: string;
};

const TYPES = ['WEEK_DAY', 'WEEKEND', 'HOLIDAY'] as const;

/** "18:30:00" → "18:30" */
const hhmm = (v?: string) => (v ? v.slice(0, 5) : '');
const toTime = (v: string) => {
  const [h, m] = v.split(':').map((x) => parseInt(x, 10));
  return { hour: h || 0, minute: m || 0 };
};

export default function EditOvertimeTime({
  value,
  onClose,
  onSaved
}: {
  /** the request being edited; null closes the dialog */
  value: EditableOvertime | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [type, setType] = useState<string>('WEEK_DAY');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!value) return;
    setStart(hhmm(value.startTime));
    setEnd(hhmm(value.endTime));
    setType(value.overTimeType || 'WEEK_DAY');
    setProblem(null);
  }, [value]);

  const save = async () => {
    if (!value) return;
    if (!start || !end) return setProblem(t('otEdit.required'));
    if (start >= end) return setProblem(t('otEdit.order'));
    setSaving(true);
    setProblem(null);
    try {
      await updateOvertime(value.id, {
        overTimeType: type,
        start_time: toTime(start),
        end_time: toTime(end)
      });
      toast.success(t('otEdit.saved'));
      onSaved();
      onClose();
    } catch (e) {
      // the backend explains which rule failed; keep the dialog open to fix it
      setProblem(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const field =
    'h-10 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-100';

  return (
    <Modal
      isOpen={!!value}
      onOpenChange={(o) => !o && !saving && onClose()}
      size="md"
      placement="center"
    >
      <ModalContent>
        <ModalHeader className="flex flex-col gap-0.5">
          <span className="text-base">{t('otEdit.title')}</span>
          <span className="text-sm font-normal text-gray-500">
            {value?.name}
            {value?.overtimeDate ? ` · ${value.overtimeDate}` : ''}
          </span>
        </ModalHeader>
        <ModalBody>
          <form
            id="ot-edit-form"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
            className="grid grid-cols-2 gap-3"
          >
            <label className="col-span-2 block text-sm">
              <span className="mb-1 block text-gray-600 dark:text-gray-300">
                {t('my.type')}
              </span>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className={field}
              >
                {TYPES.map((k) => (
                  <option key={k} value={k}>
                    {t(`my.otType.${k}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-gray-600 dark:text-gray-300">
                {t('otEdit.start')}
              </span>
              <input
                type="time"
                required
                value={start}
                onChange={(e) => setStart(e.target.value)}
                className={field}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-gray-600 dark:text-gray-300">
                {t('otEdit.end')}
              </span>
              <input
                type="time"
                required
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                className={field}
              />
            </label>
            <p className="col-span-2 text-xs text-gray-500">
              {t('otEdit.hint')}
            </p>
            {problem && (
              <p
                role="alert"
                className="col-span-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-500/10 dark:text-red-300"
              >
                {problem}
              </p>
            )}
          </form>
        </ModalBody>
        <ModalFooter>
          <Button variant="light" onPress={onClose} isDisabled={saving}>
            {t('confirm.cancel')}
          </Button>
          <Button
            color="primary"
            className="bg-indigo-600"
            type="submit"
            form="ot-edit-form"
            isLoading={saving}
          >
            {t('otEdit.save')}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
