'use client';
import React, { useEffect, useRef, useState } from 'react';
import type { Preload } from '@/lib/preload';
import { Login, Logout, Mobile, Timer1 } from 'iconsax-react';
import { myCheckIn, MyCheckIn } from '@/features/checkin/api/checkin';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { usePunch } from '@/features/attendance/hooks/usePunch';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';
import { Badge, type Tone } from '@/components/ui/badge';
import { ErrorState } from '@/components/ui/error-state';
import { formatDate } from '@/lib/i18n/tableKm';
import { usePhone } from '@/lib/device';
import { appNow } from '@/features/attendance/dayStatus';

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
  // Retry after a failed load asks the same endpoint again
  const [retry, setRetry] = useState(0);
  // set in the browser only, then every 30 s; the company's clock (UTC+7), like the punch times
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(appNow());
    const id = setInterval(() => setNow(appNow()), 30_000);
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
    setFailed(false);
    myCheckIn()
      .then((r) => setMe(r.data.payload))
      .catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, preload?.ready, retry]);
  if (failed)
    return (
      <ErrorState
        compact
        title={t('today.title')}
        message={t('home.todayFailed')}
        onRetry={() => setRetry((n) => n + 1)}
      />
    );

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

  const chip: { text: string; tone: Tone } | null = {
    loading: null,
    none: { text: t('today.stateNone'), tone: 'neutral' as Tone },
    working: { text: t('today.stateWorking'), tone: 'success' as Tone },
    done: { text: t('today.stateDone'), tone: 'brand' as Tone }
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
    <Card
      data-testid="today-checkin"
      className="h-full p-4 sm:p-5"
      role="region"
      aria-labelledby="today-checkin-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="today-checkin-title"
            className="text-sm font-medium text-muted-foreground"
          >
            {t('today.title')}
          </h2>
          <p className="text-base font-semibold text-foreground sm:text-lg">
            {dateText}
          </p>
        </div>
        {chip ? (
          <Badge
            tone={chip.tone}
            className="shrink-0"
            icon={
              state === 'working' ? (
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75 motion-reduce:animate-none" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
              ) : undefined
            }
          >
            {chip.text}
          </Badge>
        ) : (
          <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
        )}
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2">
        {tiles.map(({ key, icon: Icon, label, value }) => (
          <div
            key={key}
            className="min-w-0 rounded-lg bg-canvas px-3 py-2.5 dark:bg-white/5"
          >
            <dt className="flex items-start gap-1 text-xs font-medium text-muted-foreground">
              <Icon
                size={14}
                color="currentColor"
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <span className="line-clamp-2">{label}</span>
            </dt>
            <dd>
              {state === 'loading' ? (
                <Skeleton className="mb-1 mt-1.5 h-6 w-12" />
              ) : (
                <span
                  className={cn(
                    'mt-0.5 block text-lg font-semibold tabular-nums sm:text-xl',
                    value === '—' ? 'text-muted-foreground' : 'text-foreground'
                  )}
                >
                  {value}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>

      {phone === false && (
        <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
          <Mobile size={14} color="currentColor" aria-hidden="true" />
          {t('device.checkInOnPhone')}
        </p>
      )}
    </Card>
  );
}
