'use client';
import React, {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState
} from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Spinner } from '@nextui-org/react';
import toast from 'react-hot-toast';
import {
  Gps,
  Location,
  LoginCurve,
  LogoutCurve,
  ScanBarcode,
  TickCircle
} from 'iconsax-react';
import PageHeader from '@/components/management/PageHeader';
import { errorMessage } from '@/backend/management';
import {
  currentPosition,
  distanceMeters,
  myCheckIn,
  MyCheckIn,
  Punch,
  punchMobile,
  punchQr
} from '@/backend/checkin';
import { useI18n } from '@/lib/i18n/LanguageProvider';

const fmtDistance = (m: number) =>
  m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`;
const hhmm = (t: string) => t.slice(0, 5);

/** The signed-in person's check-in: from the phone's location, or from a scanned QR code (?t=). */
export default function CheckInPage() {
  return (
    <Suspense fallback={null}>
      <CheckIn />
    </Suspense>
  );
}

function CheckIn() {
  const { t } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const [me, setMe] = useState<MyCheckIn | null>(null);
  const [busy, setBusy] = useState<'locating' | 'sending' | 'qr' | null>(null);
  const [position, setPosition] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
  } | null>(null);
  const [result, setResult] = useState<Punch | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const qrDone = useRef(false);

  const load = useCallback(() => {
    myCheckIn()
      .then((r) => setMe(r.data.payload))
      .catch((e) => toast.error(errorMessage(e)));
  }, []);
  useEffect(load, [load]);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const showResult = (p: Punch) => {
    setResult(p);
    if (p.duplicate) toast(t('ckin.already', { time: hhmm(p.time) }));
    else if (p.lateness)
      toast(
        t(p.lateness === 'MISSED' ? 'ckin.countsMissed' : 'ckin.countsLate', {
          time: hhmm(p.time),
          limit: hhmm(p.limit || '')
        }),
        {
          icon: '⚠️',
          duration: 8000
        }
      );
    else
      toast.success(
        t(p.status === 'CHECK_IN' ? 'ckin.checkedIn' : 'ckin.checkedOut', {
          time: hhmm(p.time),
          place: p.place || ''
        })
      );
    load();
  };

  // Arrived from the QR screen: record straight away, then drop the code from the address.
  useEffect(() => {
    const token = params.get('t');
    if (!token || qrDone.current) return;
    qrDone.current = true;
    setBusy('qr');
    punchQr(token)
      .then((r) => showResult(r.data.payload))
      .catch((e) => toast.error(errorMessage(e), { duration: 6000 }))
      .finally(() => {
        setBusy(null);
        router.replace('/checkin');
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);

  const punch = async () => {
    setBusy('locating');
    let p: GeolocationPosition;
    try {
      p = await currentPosition();
    } catch (e: any) {
      setBusy(null);
      toast.error(
        e?.code === 1 ? t('ckin.locationDenied') : t('ckin.locationFailed'),
        { duration: 6000 }
      );
      return;
    }
    const pos = {
      lat: p.coords.latitude,
      lng: p.coords.longitude,
      accuracy: Math.round(p.coords.accuracy)
    };
    setPosition(pos);
    setBusy('sending');
    try {
      const r = await punchMobile(pos);
      showResult(r.data.payload);
    } catch (e) {
      toast.error(errorMessage(e), { duration: 6000 });
    } finally {
      setBusy(null);
    }
  };

  if (!me || !now)
    return (
      <div className="flex justify-center py-24">
        <Spinner />
      </div>
    );
  const mobileOn = me.methods.includes('MOBILE');
  const qrOn = me.methods.includes('QR');
  const checkedIn = me.next === 'CHECK_OUT';

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 md:p-6">
      <PageHeader
        icon={<ScanBarcode size="24" variant="Bold" color="#596AF4" />}
        title={t('ckin.title')}
        subtitle={t('ckin.subtitle')}
      />

      <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <p className="text-5xl font-semibold tabular-nums tracking-tight text-slate-900">
          {now.toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit'
          })}
          <span className="text-2xl text-slate-400">
            :{String(now.getSeconds()).padStart(2, '0')}
          </span>
        </p>
        <p className="mt-1 text-sm text-slate-500">
          {now.toLocaleDateString(undefined, {
            weekday: 'long',
            day: 'numeric',
            month: 'long'
          })}
        </p>

        <div
          className={`mx-auto mt-5 inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-medium ${
            checkedIn
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-slate-100 text-slate-600'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              checkedIn ? 'bg-emerald-500' : 'bg-slate-400'
            }`}
          />
          {checkedIn ? t('ckin.nextOut') : t('ckin.nextIn')}
        </div>

        {busy === 'qr' ? (
          <div className="mt-6 flex items-center justify-center gap-2 text-slate-600">
            <Spinner size="sm" /> {t('ckin.qrChecking')}
          </div>
        ) : mobileOn ? (
          <div className="mt-6">
            <Button
              size="lg"
              className={`h-14 w-full max-w-xs text-base font-semibold text-white ${
                checkedIn ? 'bg-rose-500' : 'bg-indigo-600'
              }`}
              startContent={
                !busy &&
                (checkedIn ? (
                  <LogoutCurve size={22} color="currentColor" />
                ) : (
                  <LoginCurve size={22} color="currentColor" />
                ))
              }
              isLoading={!!busy}
              onPress={punch}
            >
              {busy === 'locating'
                ? t('ckin.locating')
                : checkedIn
                ? t('ckin.checkOut')
                : t('ckin.checkIn')}
            </Button>
            {position && (
              <p className="mt-2 flex items-center justify-center gap-1 text-xs text-slate-400">
                <Gps size={12} color="currentColor" />{' '}
                {t('ckin.accuracy', { n: position.accuracy })}
              </p>
            )}
          </div>
        ) : null}

        {result && !result.duplicate && (
          <p className="mt-4 flex items-center justify-center gap-1.5 text-sm font-medium text-emerald-700">
            <TickCircle size={18} variant="Bold" color="currentColor" />
            {t(
              result.status === 'CHECK_IN'
                ? 'ckin.checkedIn'
                : 'ckin.checkedOut',
              { time: hhmm(result.time), place: result.place || '' }
            )}
          </p>
        )}
        {qrOn && (
          <p className="mt-4 text-sm text-slate-500">
            {mobileOn ? t('ckin.scanHint') : t('ckin.displayHint')}
          </p>
        )}
        {!mobileOn && !qrOn && (
          <p className="mt-6 text-sm text-amber-700">{t('ckin.offMethods')}</p>
        )}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="mb-3 font-semibold text-slate-900">{t('ckin.today')}</p>
          {!me.today.length ? (
            <p className="py-6 text-center text-sm text-slate-400">
              {t('ckin.noPunches')}
            </p>
          ) : (
            <ol className="space-y-2">
              {me.today.map((s, i) => (
                <li key={i} className="flex items-center gap-3 text-sm">
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full ${
                      s.status === 'CHECK_IN'
                        ? 'bg-indigo-50 text-indigo-600'
                        : 'bg-rose-50 text-rose-500'
                    }`}
                  >
                    {s.status === 'CHECK_IN' ? (
                      <LoginCurve size={16} color="currentColor" />
                    ) : (
                      <LogoutCurve size={16} color="currentColor" />
                    )}
                  </span>
                  <span className="font-medium tabular-nums text-slate-900">
                    {hhmm(s.time)}
                  </span>
                  <span className="text-slate-600">
                    {s.status === 'CHECK_IN'
                      ? t('ckin.checkIn')
                      : t('ckin.checkOut')}
                  </span>
                  <span className="ml-auto truncate text-xs text-slate-400">
                    {[s.source ? t(`ckin.source.${s.source}`) : null, s.place]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="mb-3 font-semibold text-slate-900">
            {t('ckin.places')}
          </p>
          {!me.locations.length ? (
            <p className="py-6 text-center text-sm text-slate-400">
              {t('ckin.noLocations')}
            </p>
          ) : (
            <ul className="space-y-2">
              {me.locations.map((l) => {
                const d = position ? distanceMeters(position, l) : null;
                const inside =
                  d != null && d <= l.radius + Math.min(position!.accuracy, 50);
                return (
                  <li key={l.id} className="flex items-center gap-3 text-sm">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-50 text-rose-500">
                      <Location size={16} color="currentColor" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        {l.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {t('ckin.rangeChip', { n: l.radius })}
                      </p>
                    </div>
                    {d != null && (
                      <span
                        className={`ml-auto text-xs font-medium ${
                          inside ? 'text-emerald-600' : 'text-slate-500'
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
