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
import { Spinner } from '@nextui-org/react';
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
import { PageSkeleton } from '@/components/ui/skeletons';
import { errorMessage } from '@/features/employees/api/management';
import {
  distanceMeters,
  myCheckIn,
  MyCheckIn,
  punchQr
} from '@/features/checkin/api/checkin';
import { localDay, usePunch } from '@/features/attendance/hooks/usePunch';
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
    myCheckIn()
      .then((r) => setMe(r.data.payload))
      .catch((e) => toast.error(errorMessage(e)));
  }, []);
  useEffect(load, [load, version]);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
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

  if (!me || !now) return <PageSkeleton kind="checkin" />;
  const mobileOn = me.methods.includes('MOBILE');
  const qrOn = me.methods.includes('QR');
  const checkedOut = !!me.checkedOut;
  const checkedIn = me.next === 'CHECK_OUT' && !checkedOut;
  const lastOut = [...(me.today || [])]
    .reverse()
    .find((s) => s.status === 'CHECK_OUT');
  const card =
    'rounded-2xl border border-gray-200 bg-white p-4 dark:border-gray-800 dark:bg-gray-900';

  return (
    <div className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
      <PageHeader
        icon={<ScanBarcode size="24" variant="Bold" color="#596AF4" />}
        title={t('nav.attendance')}
        subtitle={t('ckin.subtitle')}
      />

      {/* clock and what happens next */}
      <div className={`${card} p-6 text-center`}>
        <p className="text-5xl font-semibold tabular-nums tracking-tight text-gray-900 dark:text-white">
          {now.toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit'
          })}
          <span className="text-2xl text-gray-400 dark:text-gray-500">
            :{String(now.getSeconds()).padStart(2, '0')}
          </span>
        </p>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {formatDate(now, lang, {
            weekday: 'long',
            day: 'numeric',
            month: 'long'
          })}
        </p>

        <div
          className={`mx-auto mt-5 inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${
            checkedIn || checkedOut
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
              : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              checkedIn || checkedOut ? 'bg-emerald-500' : 'bg-gray-400'
            }`}
          />
          {checkedOut
            ? t('ckin.doneOut', { time: lastOut ? hhmm(lastOut.time) : '' })
            : checkedIn
            ? t('ckin.nextOut')
            : t('ckin.nextIn')}
        </div>

        {qrBusy || busy ? (
          <div className="mt-5 flex items-center justify-center gap-2 text-sm text-gray-600 dark:text-gray-300">
            <Spinner size="sm" />
            {qrBusy
              ? t('ckin.qrChecking')
              : busy === 'locating'
              ? t('ckin.locating')
              : t('ckin.sending')}
          </div>
        ) : last && !last.duplicate ? (
          <p className="mt-5 flex items-center justify-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
            <TickCircle size={18} variant="Bold" color="currentColor" />
            {t(
              last.status === 'CHECK_IN' ? 'ckin.checkedIn' : 'ckin.checkedOut',
              {
                time: hhmm(last.time),
                place: last.place || ''
              }
            )}
          </p>
        ) : null}

        {mobileOn && (
          <p className="mx-auto mt-5 flex max-w-xs items-center justify-center gap-2 rounded-xl bg-indigo-50 px-3 py-2.5 text-sm font-medium text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-200">
            <FingerScan size={18} color="currentColor" className="shrink-0" />
            {checkedOut
              ? t('ckin.holdOutAgain')
              : checkedIn
              ? t('ckin.holdOut')
              : t('ckin.holdIn')}
          </p>
        )}
        {position && (
          <p className="mt-2 flex items-center justify-center gap-1 text-xs text-gray-400">
            <Gps size={12} color="currentColor" />{' '}
            {t('ckin.accuracy', { n: position.accuracy })}
          </p>
        )}
        {qrOn && (
          <p className="mt-3 text-sm text-gray-500 dark:text-gray-400">
            {mobileOn ? t('ckin.scanHint') : t('ckin.displayHint')}
          </p>
        )}
        {!mobileOn && !qrOn && (
          <p className="mt-5 text-sm text-amber-700 dark:text-amber-300">
            {t('ckin.offMethods')}
          </p>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* today's punches as a timeline */}
        <div className={card}>
          <div className="mb-3 flex items-center justify-between">
            <p className="font-semibold text-gray-900 dark:text-white">
              {t('ckin.today')}
            </p>
            <Link
              href="/summary/attendance"
              className="text-sm font-medium text-indigo-600 dark:text-indigo-400"
            >
              {t('ckin.history')}
            </Link>
          </div>
          {!me.today.length ? (
            <p className="py-6 text-center text-sm text-gray-400">
              {t('ckin.noPunches')}
            </p>
          ) : (
            <ol className="relative space-y-3 before:absolute before:bottom-4 before:left-4 before:top-4 before:w-px before:bg-gray-200 dark:before:bg-gray-700">
              {me.today.map((s, i) => (
                <li
                  key={i}
                  className="relative flex items-center gap-3 text-sm"
                >
                  <span
                    className={`z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-white dark:ring-gray-900 ${
                      s.status === 'CHECK_IN'
                        ? 'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300'
                        : 'bg-rose-50 text-rose-500 dark:bg-rose-500/20 dark:text-rose-300'
                    }`}
                  >
                    {s.status === 'CHECK_IN' ? (
                      <LoginCurve size={16} color="currentColor" />
                    ) : (
                      <LogoutCurve size={16} color="currentColor" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="font-medium text-gray-900 dark:text-white">
                      <span className="tabular-nums">{hhmm(s.time)}</span>{' '}
                      <span className="font-normal text-gray-600 dark:text-gray-300">
                        {s.status === 'CHECK_IN'
                          ? t('ckin.checkIn')
                          : t('ckin.checkOut')}
                      </span>
                    </p>
                    <p className="truncate text-xs text-gray-400">
                      {[s.source ? t(`ckin.source.${s.source}`) : null, s.place]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* where check-in is allowed, and how far away the phone was last time */}
        <div className={card}>
          <p className="mb-3 font-semibold text-gray-900 dark:text-white">
            {t('ckin.places')}
          </p>
          {!me.locations.length ? (
            <p className="py-6 text-center text-sm text-gray-400">
              {t('ckin.noLocations')}
            </p>
          ) : (
            <ul className="space-y-3">
              {me.locations.map((l) => {
                const d = position ? distanceMeters(position, l) : null;
                const inside =
                  d != null && d <= l.radius + Math.min(position!.accuracy, 50);
                return (
                  <li key={l.id} className="flex items-center gap-3 text-sm">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-500 dark:bg-rose-500/20 dark:text-rose-300">
                      <Location size={16} color="currentColor" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-gray-900 dark:text-white">
                        {l.name}
                      </p>
                      <p className="text-xs text-gray-400">
                        {t('ckin.rangeChip', { n: l.radius })}
                      </p>
                    </div>
                    {d != null && (
                      <span
                        className={`ml-auto text-xs font-medium ${
                          inside
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-gray-500'
                        }`}
                      >
                        {inside
                          ? t('ckin.inside')
                          : t('ckin.away', { d: fmtDistance(d) })}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
