'use client';
/**
 * A month of my attendance as a calendar (Monday first). Each working day shows its number and the
 * icon of its kind on the kind's colour, so a status is never colour alone; the legend under the grid
 * gives the words, and each day's button says it in full ("Tue 8 Dec: Late 14 min"). Tapping a day
 * opens it. Days that are dimmed do not match the chosen filter.
 */
import * as React from 'react';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';
import { TONE_CLASSES } from '@/lib/ui/status';
import { cn } from '@/lib/utils';
import { isoDay } from '@/lib/listFormat';
import {
  type AttDay,
  type DayKind,
  KIND_TONE,
  dayKind,
  kindKey
} from '../dayStatus';
import { KindIcon, kindMinutes } from './dayParts';

export default function MonthCalendar({
  year,
  month0,
  days,
  today,
  matches,
  onPick,
  selected
}: {
  year: number;
  month0: number;
  days: Map<string, AttDay>;
  today: string;
  /** false = dim the day (it does not match the filter) */
  matches?: (d: AttDay) => boolean;
  onPick: (d: AttDay) => void;
  selected?: string | null;
}) {
  const { t, lang } = useI18n();
  const first = new Date(year, month0, 1);
  const lead = (first.getDay() + 6) % 7; // Monday first
  const count = new Date(year, month0 + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: count }, (_, i) =>
      isoDay(new Date(year, month0, i + 1))
    )
  ];
  while (cells.length % 7) cells.push(null);

  // Monday..Sunday headers (a week that starts on a Monday)
  const heads = Array.from({ length: 7 }, (_, i) =>
    formatDate(new Date(2024, 0, 1 + i), lang, { weekday: 'short' })
  );

  const kinds = new Set<DayKind>();
  days.forEach((d) => {
    const k = dayKind(d, today);
    if (k !== 'weekend') kinds.add(k);
  });
  const LEGEND: DayKind[] = [
    'onTime',
    'working',
    'late',
    'early',
    'missIn',
    'missOut',
    'absent',
    'leave',
    'excused',
    'holiday'
  ];

  return (
    <div>
      <div
        role="group"
        aria-label={formatDate(first, lang, { month: 'long', year: 'numeric' })}
        className="grid grid-cols-7 gap-1"
      >
        <div aria-hidden className="contents">
          {heads.map((h, i) => (
            <div
              key={i}
              className={cn(
                'pb-1 text-center text-xs font-medium text-muted-foreground',
                i >= 5 && 'opacity-70'
              )}
            >
              {h}
            </div>
          ))}
        </div>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <React.Fragment key={w}>
            {cells.slice(w * 7, w * 7 + 7).map((iso, i) => {
              if (!iso) return <div key={`e${w}-${i}`} aria-hidden />;
              const n = Number(iso.slice(8));
              const d = days.get(iso);
              const future = iso > today;
              const k = d ? dayKind(d, today) : null;
              const quiet = !d || k === 'weekend' || k === 'holiday' || future;
              const dim = !!d && !!matches && !matches(d);
              const mins = d && k ? kindMinutes(d, k) : null;
              const name = `${formatDate(new Date(year, month0, n), lang, {
                weekday: 'short',
                day: 'numeric',
                month: 'short'
              })}${
                k
                  ? `: ${t(kindKey(k))}${
                      mins ? ` ${t('att.minShort', { m: mins })}` : ''
                    }`
                  : ''
              }`;
              return (
                <div key={iso} className="min-w-0">
                  <button
                    type="button"
                    disabled={!d || future}
                    aria-label={name}
                    aria-current={iso === today ? 'date' : undefined}
                    aria-pressed={selected === iso}
                    onClick={() => d && onPick(d)}
                    className={cn(
                      'flex h-12 w-full flex-col items-center justify-center gap-0.5 rounded-lg text-sm tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-14',
                      d && !future
                        ? 'hover:bg-canvas dark:hover:bg-white/5'
                        : 'cursor-default',
                      quiet ? 'text-muted-foreground' : 'text-foreground',
                      iso === today && 'ring-1 ring-primary/60',
                      selected === iso && 'bg-primary-soft',
                      dim && 'opacity-30'
                    )}
                  >
                    <span
                      className={cn(
                        'leading-none',
                        iso === today
                          ? 'font-bold text-primary-text'
                          : 'font-medium'
                      )}
                    >
                      {n}
                    </span>
                    {k && k !== 'weekend' ? (
                      <span
                        aria-hidden
                        className={cn(
                          'flex h-5 w-5 items-center justify-center rounded-full',
                          TONE_CLASSES[KIND_TONE[k]]
                        )}
                      >
                        <KindIcon kind={k} size={12} />
                      </span>
                    ) : (
                      <span aria-hidden className="h-5" />
                    )}
                  </button>
                </div>
              );
            })}
          </React.Fragment>
        ))}
      </div>

      {/* the words for the icons on this month */}
      {kinds.size > 0 && (
        <ul
          aria-label={t('att.legend')}
          className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 border-t border-border pt-3"
        >
          {LEGEND.filter((k) => kinds.has(k)).map((k) => (
            <li
              key={k}
              className="flex items-center gap-1.5 text-xs text-secondary-fg"
            >
              <span
                aria-hidden
                className={cn(
                  'flex h-4 w-4 items-center justify-center rounded-full',
                  TONE_CLASSES[KIND_TONE[k]]
                )}
              >
                <KindIcon kind={k} size={10} />
              </span>
              {t(kindKey(k))}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
