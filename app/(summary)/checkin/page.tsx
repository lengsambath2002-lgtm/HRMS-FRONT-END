'use client';
import React, {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import {
  FingerScan,
  Gps,
  Location,
  LoginCurve,
  LogoutCurve,
  ScanBarcode,
  TickCircle
} from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import PageShell from '@/components/layout/PageShell';
import { PageSkeleton, Spinner } from '@/components/ui/skeletons';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Banner } from '@/components/ui/banner';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { errorMessage } from '@/features/employees/api/management';
import {
  distanceMeters,
  myCheckIn,
  MyCheckIn,
  punchQr
} from '@/features/checkin/api/checkin';
import { localDay, usePunch } from '@/features/attendance/hooks/usePunch';
import { appNow } from '@/features/attendance/dayStatus';
import HoldToPunch from '@/features/attendance/components/HoldToPunch';
import { useI18n } from '@/lib/i18n/LanguageProvider';
import { formatDate } from '@/lib/i18n/tableKm';

const fmtDistance = (m: number) =>
  m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
const hhmm = (t: string) => t.slice(0, 5);

/** The signed-in person's check-in: from the phone's location, or from a scanned QR code (?t=). */
export default function CheckInPage() {
  return (
    <Suspense fallback={<PageSkeleton kind="checkin" />}>
      <CheckIn />
    </Suspense>
  );
}

function CheckIn() {
  const { t, lang } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const [me, setMe] = useState<MyCheckIn | null>(null);
  const [qrBusy, setQrBusy] = useState(false);
  // the first load failed: show an error with Retry instead of an endless skeleton
  const [loadError, setLoadError] = useState<string | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const qrDone = useRef(false);
  // punches come from the Scan button (press and hold); this page shows the result
  const punchState = usePunch();
  const { busy, version, recorded } = punchState;
  // only today's result and location; the store lives as long as the app (WebView) does
  const fresh = !!now && punchState.day === localDay(now);
  const last = fresh ? punchState.last : null;
  const position = fresh ? punchState.position : null;

  const load = useCallback(() => {
    setLoadError(null);
    myCheckIn()
      .then((r) => setMe(r.data.payload))
      .catch((e) => {
        toast.error(errorMessage(e));
        setLoadError(errorMessage(e));
      });
  }, []);
  useEffect(load, [load, version]);
  useEffect(() => {
    // the company's clock (UTC+7), the same zone as the recorded punch times
    setNow(appNow());
    const id = setInterval(() => setNow(appNow()), 1000);
    return () => clearInterval(id);
  }, []);

  // Arrived from the QR screen: record straight away, then drop the code from the address.
  useEffect(() => {
    const token = params.get('t');
    if (!token || qrDone.current) return;
    qrDone.current = true;
    setQrBusy(true);
    punchQr(token)
      .then((r) => recorded(r.data.payload, t))
      .catch((e) => toast.error(errorMessage(e), { duration: 6000 }))
      .finally(() => {
        setQrBusy(false);
        router.replace('/checkin');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  if (!me && loadError)
    return (
      <PageShell width="form">
        <ErrorState message={loadError} onRetry={load} />
      </PageShell>
    );
  if (!me || !now) return <PageSkeleton kind="checkin" />;
  const mobileOn = me.methods.includes('MOBILE');
  const qrOn = me.methods.includes('QR');
  const checkedOut = !!me.checkedOut;
  const checkedIn = me.next === 'CHECK_OUT' && !checkedOut;
  const lastOut = [...(me.today || [])]
    .reverse()
    .find((s) => s.status === 'CHECK_OUT');

  return (
    // PageShell scrolls inside the layout's overflow-hidden main area (F26)
    <PageShell width="form">
      <PageHeader
        icon={<ScanBarcode size="24" variant="Bold" color="currentColor" />}
        title={t('nav.checkin')}
        subtitle={t('ckin.subtitle')}
      />

      {/* clock and what happens next */}
      <Card className="px-4 py-6 text-center sm:px-6">
        <p className="text-4xl font-bold tabular-nums text-foreground sm:text-5xl">
          {now.toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit'
          })}
          <span className="text-2xl font-semibold text-muted-foreground">
            :{String(now.getSeconds()).padStart(2, '0')}
          </span>
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatDate(now, lang, {
            weekday: 'long',
            day: 'numeric',
            month: 'long'
          })}
        </p>

        <div className="mt-5 flex justify-center">
          <Badge
            dot
            tone={checkedIn || checkedOut ? 'success' : 'neutral'}
            className="px-3 py-1 text-sm"
          >
            {checkedOut
              ? t('ckin.doneOut', { time: lastOut ? hhmm(lastOut.time) : '' })
              : checkedIn
              ? t('ckin.nextOut')
              : t('ckin.nextIn')}
          </Badge>
        </div>

        {/* check-in progress and result, announced to screen readers (B12) */}
        <div aria-live="polite" aria-atomic="true">
          {qrBusy || busy ? (
            <div className="mt-5 flex items-center justify-center gap-2 text-sm text-secondary-fg">
              <Spinner size="sm" />
              {qrBusy
                ? t('ckin.qrChecking')
                : busy === 'locating'
                ? t('ckin.locating')
                : t('ckin.sending')}
            </div>
          ) : last && !last.duplicate ? (
            <p className="mt-5 flex items-center justify-center gap-1.5 text-sm font-medium text-success-text">
              <TickCircle
                size={18}
                variant="Bold"
                color="currentColor"
                aria-hidden="true"
              />
              {t(
                last.status === 'CHECK_IN'
                  ? 'ckin.checkedIn'
                  : 'ckin.checkedOut',
                {
                  time: hhmm(last.time),
                  place: last.place || ''
                }
              )}
            </p>
          ) : null}
        </div>

        {/* the action itself (same punch as the tab bar's Scan button) */}
        {mobileOn && (
          <div className="mx-auto mt-5 max-w-sm space-y-2">
            <HoldToPunch next={me.next} />
            <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <FingerScan
                size={14}
                color="currentColor"
                className="shrink-0"
                aria-hidden="true"
              />
              {checkedOut ? t('ckin.holdOutAgain') : t('att.holdHint')}
            </p>
          </div>
        )}
        {position && (
          <p className="mt-2 flex items-center justify-center gap-1 text-xs text-muted-foreground">
            <Gps size={14} color="currentColor" aria-hidden="true" />{' '}
            {t('ckin.accuracy', { n: position.accuracy })}
          </p>
        )}
        {qrOn && (
          <p className="mt-3 text-sm text-muted-foreground">
            {mobileOn ? t('ckin.scanHint') : t('ckin.displayHint')}
          </p>
        )}
        {!mobileOn && !qrOn && (
          <Banner tone="warning" className="mt-5 text-left">
            {t('ckin.offMethods')}
          </Banner>
        )}
      </Card>

      <div className="grid gap-4 md:grid-cols-2 md:gap-6">
        {/* today's punches as a timeline */}
        <Card>
          <CardHeader className="items-center">
            <CardTitle className="min-w-0 flex-1 text-base sm:text-base">
              {t('ckin.today')}
            </CardTitle>
            <Link
              href="/summary/attendance"
              className="-my-2 inline-flex min-h-10 shrink-0 items-center rounded-lg px-2 text-sm font-medium text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('ckin.history')}
            </Link>
          </CardHeader>
          <CardContent>
            {!me.today.length ? (
              <EmptyState
                compact
                icon={<LoginCurve size={32} color="currentColor" />}
                title={t('ckin.noPunches')}
              />
            ) : (
              <ol className="relative space-y-3 before:absolute before:bottom-4 before:left-4 before:top-4 before:w-px before:bg-border">
                {me.today.map((s, i) => (
                  <li
                    key={i}
                    className="relative flex items-center gap-3 text-sm"
                  >
                    <span
                      aria-hidden="true"
                      className={`z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-background ${
                        s.status === 'CHECK_IN'
                          ? 'bg-primary-soft text-primary-text'
                          : 'bg-warning-soft text-warning-text'
                      }`}
                    >
                      {s.status === 'CHECK_IN' ? (
                        <LoginCurve size={16} color="currentColor" />
                      ) : (
                        <LogoutCurve size={16} color="currentColor" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        <span className="tabular-nums">{hhmm(s.time)}</span>{' '}
                        <span className="font-normal text-secondary-fg">
                          {s.status === 'CHECK_IN'
                            ? t('ckin.checkIn')
                            : t('ckin.checkOut')}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
                        {[
                          s.source ? t(`ckin.source.${s.source}`) : null,
                          s.place
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        {/* where check-in is allowed, and how far away the phone was last time */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base sm:text-base">
              {t('ckin.places')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!me.locations.length ? (
              <EmptyState
                compact
                icon={<Location size={32} color="currentColor" />}
                title={t('ckin.noLocations')}
              />
            ) : (
              <ul className="space-y-3">
                {me.locations.map((l) => {
                  const d = position ? distanceMeters(position, l) : null;
                  const inside =
                    d != null &&
                    d <= l.radius + Math.min(position!.accuracy, 50);
                  return (
                    <li key={l.id} className="flex items-center gap-3 text-sm">
                      <span
                        aria-hidden="true"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-text"
                      >
                        <Location size={16} color="currentColor" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-foreground [overflow-wrap:anywhere]">
                          {l.name}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {t('ckin.rangeChip', { n: l.radius })}
                        </p>
                      </div>
                      {d != null && (
                        <Badge
                          tone={inside ? 'success' : 'neutral'}
                          className="shrink-0"
                        >
                          {inside
                            ? t('ckin.inside')
                            : t('ckin.away', { d: fmtDistance(d) })}
                        </Badge>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
