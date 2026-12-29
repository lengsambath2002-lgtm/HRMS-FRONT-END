'use client';
/**
 * The top of My attendance: today at a glance and the one action. Shows the state in words (not
 * checked in / working since 08:02 / done), the times, time worked, a late or "leaving now is early"
 * hint, and on a phone the big "Hold to check in / out" button (the same punch as the tab bar's Scan
 * button). On a computer it says to use the phone, like the Summary card.
 */
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight2, Clock, InfoCircle, Mobile } from 'iconsax-react';
import { myCheckIn, MyCheckIn } from '@/features/checkin/api/checkin';
import { usePunch } from '@/features/attendance/hooks/usePunch';
import { Card } from '@/components/ui/card';
import { Badge, type Tone } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { usePhone } from '@/lib/device';
import { formatDate } from '@/lib/i18n/tableKm';
import { fmtTime, isoDay } from '@/lib/listFormat';
import { cn } from '@/lib/utils';
import HoldToPunch from './HoldToPunch';
import {
  type AttDay,
  appNow,
  durationMinutes,
  fmtHours,
  minutesOf
} from '../dayStatus';

const hhmm = (t?: string | null) => (t ? fmtTime(t) : '');

export default function TodayHero({ today: row }: { today?: AttDay }) {
  const { t, lang } = useI18n();
  const phone = usePhone();
  const version = usePunch((s) => s.version);
  const [me, setMe] = useState<MyCheckIn | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(appNow());
    const id = setInterval(() => setNow(appNow()), 15_000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    let live = true;
    setFailed(false);
    myCheckIn()
      .then((r) => live && setMe(r.data.payload))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [version, retry]);

  if (failed && !me)
    return (
      <ErrorState
        compact
        title={t('today.title')}
        message={t('home.todayFailed')}
        onRetry={() => setRetry((n) => n + 1)}
      />
    );

  const scans = me?.today ?? [];
  const firstIn = scans.find((s) => s.status === 'CHECK_IN');
  const lastOut = [...scans].reverse().find((s) => s.status === 'CHECK_OUT');
  const working = !!me && me.next === 'CHECK_OUT' && !me.checkedOut;
  const state: 'loading' | 'none' | 'working' | 'done' =
    !me || !now
      ? 'loading'
      : !scans.length
      ? 'none'
      : working
      ? 'working'
      : 'done';

  const nowMin = now ? now.getHours() * 60 + now.getMinutes() : 0;
  const start = minutesOf(firstIn?.time);
  const end = state === 'working' ? nowMin : minutesOf(lastOut?.time);
  const worked =
    start !== null && end !== null && end >= start ? end - start : null;

  // the day's schedule and flags come with the month list (same day, company time)
  const todayRow = row && now && row.date === isoDay(now) ? row : undefined;
  const startAt = minutesOf(todayRow?.startTime);
  const endAt = minutesOf(todayRow?.endTime);
  const lateMin =
    todayRow?.lateIn === 1
      ? durationMinutes(todayRow.lateTime)
      : start !== null && startAt !== null && start - startAt > 1
      ? start - startAt
      : 0;

  const chip: { text: string; tone: Tone } | null = {
    loading: null,
    none: { text: t('today.stateNone'), tone: 'neutral' as Tone },
    working: { text: t('today.stateWorking'), tone: 'success' as Tone },
    done: { text: t('today.stateDone'), tone: 'brand' as Tone }
  }[state];

  // one hint at most: what matters right now
  let hint: { text: string; tone: 'warning' | 'info' } | null = null;
  if (state === 'none' && startAt !== null && nowMin > startAt)
    hint = {
      text: t('att.hintNotIn', { time: hhmm(todayRow?.startTime) }),
      tone: 'warning'
    };
  else if (lateMin > 0 && state !== 'loading' && state !== 'none')
    hint = {
      text: t('att.hintLate', {
        d: fmtHours(lateMin),
        time: hhmm(todayRow?.startTime)
      }),
      tone: 'warning'
    };
  else if (state === 'working' && endAt !== null && nowMin < endAt)
    hint = {
      text: t('att.hintEarly', { time: hhmm(todayRow?.endTime) }),
      tone: 'info'
    };

  const mobileOn = !!me?.methods.includes('MOBILE');
  const qrOn = !!me?.methods.includes('QR');

  return (
    <Card
      data-testid="attendance-today"
      role="region"
      aria-labelledby="att-today-title"
      className="overflow-hidden"
    >
      <div className="p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="att-today-title"
              className="text-sm font-medium text-muted-foreground"
            >
              {t('today.title')}
            </h2>
            <p className="text-base font-semibold text-foreground sm:text-lg">
              {now
                ? formatDate(now, lang, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long'
                  })
                : '\u00a0'}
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
            <Skeleton className="h-6 w-24 shrink-0 rounded-full" />
          )}
        </div>

        {/* the big line: what is true now, in words */}
        <div className="mt-4" aria-live="polite">
          {state === 'loading' ? (
            <>
              <Skeleton className="h-9 w-40" />
              <Skeleton className="mt-2 h-4 w-52" />
            </>
          ) : state === 'none' ? (
            <>
              <p className="text-4xl font-bold tabular-nums tracking-tight text-foreground">
                {now ? isoTime(now) : ''}
              </p>
              <p className="mt-1 text-sm text-secondary-fg">
                {todayRow?.startTime
                  ? t('att.startsAt', {
                      start: hhmm(todayRow.startTime),
                      end: hhmm(todayRow.endTime)
                    })
                  : t('ckin.nextIn')}
              </p>
            </>
          ) : state === 'working' ? (
            <>
              <p className="text-4xl font-bold tabular-nums tracking-tight text-foreground">
                {fmtHours(worked)}
              </p>
              <p className="mt-1 text-sm text-secondary-fg">
                {t('att.workingSince', { time: hhmm(firstIn?.time) })}
              </p>
            </>
          ) : (
            <>
              <p className="text-4xl font-bold tabular-nums tracking-tight text-foreground">
                {hhmm(firstIn?.time) || '—'}
                <span className="px-2 text-muted-foreground">–</span>
                {hhmm(lastOut?.time) || '—'}
              </p>
              <p className="mt-1 text-sm text-secondary-fg">
                {t('att.workedToday', { d: fmtHours(worked) })}
              </p>
            </>
          )}
        </div>

        {hint && (
          <p
            className={cn(
              'mt-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm',
              hint.tone === 'warning'
                ? 'bg-warning-soft text-warning-text'
                : 'bg-info-soft text-info-text'
            )}
          >
            {hint.tone === 'warning' ? (
              <Clock
                size={18}
                color="currentColor"
                className="mt-px shrink-0"
                aria-hidden
              />
            ) : (
              <InfoCircle
                size={18}
                color="currentColor"
                className="mt-px shrink-0"
                aria-hidden
              />
            )}
            <span>{hint.text}</span>
          </p>
        )}

        {/* the one action */}
        {state !== 'loading' && (
          <div className="mt-4 space-y-2">
            {phone && mobileOn ? (
              <>
                <HoldToPunch next={me!.next} />
                {state === 'done' && (
                  <p className="text-center text-xs text-muted-foreground">
                    {t('ckin.holdOutAgain')}
                  </p>
                )}
              </>
            ) : phone && qrOn ? (
              <p className="rounded-lg bg-primary-soft px-3 py-2.5 text-sm font-medium text-primary-text">
                {t('ckin.scanHint')}
              </p>
            ) : phone === false ? (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Mobile size={16} color="currentColor" aria-hidden />
                {t('device.checkInOnPhone')}
              </p>
            ) : null}
          </div>
        )}
      </div>

      {/* today's punches and places live on the Check in page */}
      {phone && (
        <Link
          href="/checkin"
          className="flex min-h-11 items-center justify-between gap-2 border-t border-border px-4 text-sm font-medium text-primary-text hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-6"
        >
          <span>
            {scans.length
              ? t('att.punchesToday', { n: scans.length })
              : t('att.placesLink')}
          </span>
          <ArrowRight2 size={16} color="currentColor" aria-hidden />
        </Link>
      )}
    </Card>
  );
}

const isoTime = (d: Date) =>
  `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(
    2,
    '0'
  )}`;
