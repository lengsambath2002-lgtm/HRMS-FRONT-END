'use client';
/**
 * One day of my attendance (a NextUI modal: a bottom sheet on phones). Times, what counted (late,
 * left early, no check-out…), time worked, the leave or holiday note, and on a problem day the main
 * action "Ask for a correction". That button closes this window first; the page opens the correction
 * form (also NextUI) only once this one is gone, so two focus traps never run at once.
 */
import {
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader
} from '@nextui-org/react';
import { Edit2 } from 'iconsax-react';
import { Button } from '@/components/ui/button';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';
import { fmtTime, parseDay } from '@/lib/listFormat';
import { REQUEST_MODAL_CLASSES } from '@/features/requests/components/modalLook';
import {
  type AttDay,
  canCorrect,
  dayKind,
  durationMinutes,
  fmtHours,
  isProblem,
  workedMinutes
} from '../dayStatus';
import { DayTagList } from './dayParts';

export default function DayDetail({
  open,
  day,
  today,
  now,
  onClose,
  correctionAvailable,
  onCorrect
}: {
  open: boolean;
  /** kept while the window closes, so its content does not vanish mid-animation */
  day: AttDay | null;
  today: string;
  now: Date;
  onClose: () => void;
  /** the company has an active attendance correction form */
  correctionAvailable: boolean;
  onCorrect: (d: AttDay) => void;
}) {
  const { t, lang } = useI18n();
  const d = day;
  const k = d ? dayKind(d, today) : null;
  const problem = !!k && isProblem(k);
  const allowed = !!d && canCorrect(d.date, today);
  const worked = d ? workedMinutes(d, today, now) : null;
  const note = d ? d.holiday || d.reason || d.expDay || '' : '';

  const tile = (
    label: string,
    value: React.ReactNode,
    sub?: React.ReactNode
  ) => (
    <div className="min-w-0 rounded-xl bg-canvas px-3 py-2.5 dark:bg-white/5">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums text-foreground">
        {value}
      </dd>
      {sub ? <dd className="text-xs text-warning-text">{sub}</dd> : null}
    </div>
  );

  return (
    <Modal
      isOpen={open && !!d}
      onOpenChange={(o) => !o && onClose()}
      placement="auto"
      size="md"
      scrollBehavior="inside"
      classNames={REQUEST_MODAL_CLASSES}
    >
      <ModalContent>
        {d && (
          <>
            <ModalHeader className="flex flex-col gap-2 pr-12">
              <span className="text-lg font-semibold leading-snug text-foreground">
                {formatDate(parseDay(d.date)!, lang, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric'
                })}
              </span>
              <DayTagList d={d} today={today} />
            </ModalHeader>
            <ModalBody>
              <dl className="grid grid-cols-2 gap-2">
                {tile(
                  t('my.checkIn'),
                  d.checkIn ? fmtTime(d.checkIn) : '—',
                  d.lateIn === 1
                    ? t('att.lateBy', { m: durationMinutes(d.lateTime) })
                    : undefined
                )}
                {tile(
                  t('my.checkOut'),
                  d.checkOut ? fmtTime(d.checkOut) : '—',
                  d.earlyOut === 1
                    ? t('att.earlyBy', { m: durationMinutes(d.earlyOutTime) })
                    : undefined
                )}
                {tile(t('att.hours'), fmtHours(worked))}
                {tile(
                  t('my.schedule'),
                  d.startTime && d.endTime
                    ? `${fmtTime(d.startTime)}–${fmtTime(d.endTime)}`
                    : '—'
                )}
              </dl>
              {note && (
                <p className="rounded-xl border border-border px-3 py-2.5 text-sm text-secondary-fg [overflow-wrap:anywhere]">
                  <span className="font-medium text-foreground">
                    {t('my.note')}:{' '}
                  </span>
                  {note}
                </p>
              )}
              {problem && (
                <p className="text-sm text-secondary-fg">
                  {!allowed
                    ? t('att.tooOld', { n: 60 })
                    : correctionAvailable
                    ? t('att.correctHint')
                    : t('att.noCorrectionForm')}
                </p>
              )}
            </ModalBody>
            <ModalFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button
                variant="secondary"
                onClick={onClose}
                className="w-full sm:w-auto"
              >
                {t('common.close')}
              </Button>
              {problem && allowed && correctionAvailable && (
                <Button
                  onClick={() => onCorrect(d)}
                  className="w-full sm:w-auto"
                  size="lg"
                >
                  <Edit2 size={18} color="currentColor" aria-hidden />
                  {t('att.askCorrection')}
                </Button>
              )}
            </ModalFooter>
          </>
        )}
      </ModalContent>
    </Modal>
  );
}
