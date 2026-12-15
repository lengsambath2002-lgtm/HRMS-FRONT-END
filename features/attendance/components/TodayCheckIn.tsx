'use client';
import React, { useEffect, useRef, useState } from 'react';
import type { Preload } from '@/lib/preload';
import { Login, Logout, Mobile, Timer1 } from 'iconsax-react';
import { myCheckIn, MyCheckIn } from '@/features/checkin/api/checkin';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { usePunch } from '@/features/attendance/hooks/usePunch';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { formatDate } from '@/lib/i18n/tableKm';
import { usePhone } from '@/lib/device';

const hhmm = (t?: string) => (t ? t.slice(0, 5) : '');
const minutesOf = (t?: string) => {
  if (!t) return null;
  const [h, m] = t.split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};

/**
 * Summary card: today's check in / check out and time worked. On a phone, checking in is the Scan
 * button in the tab bar; on a computer the card points to the phone app (rules in lib/device.ts).
 */
export default function TodayCheckIn({
  preload
}: {
  /** today's status from the dashboard's GET /v1/me/home (first load only) */
  preload?: Preload<MyCheckIn>;
} = {}) {
  // reload after a check-in / check-out from the Scan button
  const version = usePunch((s) => s.version);
  const { t, lang } = useI18n();
  const phone = usePhone();
  const [me, setMe] = useState<MyCheckIn | null>(null);
  const [failed, setFailed] = useState(false);
  // set on the phone only (the server's clock and time zone differ), then every 30 s
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const preloadUsed = useRef(false);
  useEffect(() => {
    if (preload && !preloadUsed.current) {
      if (!preload.ready) return; // the page is still loading it
      preloadUsed.current = true;
      if (preload.value) {
        setMe(preload.value);
        return;
      }
    }
    myCheckIn()
      .then((r) => setMe(r.data.payload))
      .catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, preload?.ready]);
  if (failed) return null;

  const scans = me?.today || [];
  const firstIn = scans.find((s) => s.status === 'CHECK_IN');
  const lastOut = [...scans].reverse().find((s) => s.status === 'CHECK_OUT');
  const working = me?.next === 'CHECK_OUT' && !me?.checkedOut;
  const state: 'loading' | 'none' | 'working' | 'done' =
    !me || !now
      ? 'loading'
      : !scans.length
      ? 'none'
      : working
      ? 'working'
      : 'done';

  // time worked: first check-in to last check-out, or to now while still checked in
  const start = minutesOf(firstIn?.time);
  const end =
    state === 'working' && now
      ? now.getHours() * 60 + now.getMinutes()
      : minutesOf(lastOut?.time);
  const worked =
    start !== null && end !== null && end >= start ? end - start : null;
  const workedText =
    worked === null
      ? '—'
      : t('today.duration', {
          h: String(Math.floor(worked / 60)),
          m: String(worked % 60).padStart(2, '0')
        });

  const dateText = now
    ? formatDate(now, lang, { weekday: 'long', day: 'numeric', month: 'long' })
    : undefined;

  const chip = {
    loading: null,
    none: {
      text: t('today.stateNone'),
      cls: 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
    },
    working: {
      text: t('today.stateWorking'),
      cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
    },
    done: {
      text: t('today.stateDone'),
      cls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
    }
  }[state];

  const tiles = [
    {
      key: 'in',
      icon: Login,
      label: t('today.checkIn'),
      value: hhmm(firstIn?.time) || '—'
    },
    {
      key: 'out',
      icon: Logout,
      label: t('today.checkOut'),
      value: state === 'done' ? hhmm(lastOut?.time) || '—' : '—'
    },
    { key: 'worked', icon: Timer1, label: t('today.worked'), value: workedText }
  ];

  return (
    <section
      data-testid="today-checkin"
      className="mb-2 rounded-2xl bg-white p-4 shadow-md dark:border dark:border-gray-800 dark:bg-transparent sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-gray-400">
            {t('today.title')}
          </p>
          <p className="truncate text-base font-semibold text-gray-900 dark:text-white">
            {dateText}
          </p>
        </div>
        {chip ? (
          <span
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
              chip.cls
            )}
          >
            {state === 'working' && (
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
            )}
            {chip.text}
          </span>
        ) : (
          <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
        )}
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2">
        {tiles.map(({ key, icon: Icon, label, value }) => (
          <div
            key={key}
            className="rounded-xl bg-gray-50 px-3 py-2.5 dark:bg-gray-800/60"
          >
            <p className="flex items-center gap-1 truncate text-[11px] font-medium text-gray-500 dark:text-gray-400">
              <Icon size={13} color="currentColor" />
              {label}
            </p>
            {state === 'loading' ? (
              <Skeleton className="mb-1 mt-1.5 h-5 w-12" />
            ) : (
              <p
                className={cn(
                  'mt-0.5 text-lg font-semibold tabular-nums',
                  value === '—'
                    ? 'text-gray-300 dark:text-gray-600'
                    : 'text-gray-900 dark:text-white'
                )}
              >
                {value}
              </p>
            )}
          </div>
        ))}
      </div>

      {phone === false && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
          <Mobile size={14} color="currentColor" />
          {t('device.checkInOnPhone')}
        </p>
      )}
    </section>
  );
}
