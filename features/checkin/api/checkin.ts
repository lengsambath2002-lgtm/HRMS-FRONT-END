// Check-in: locations (point + range), allowed methods, scanning machines, and punches.
import ihttps, { updateToken } from '@/lib/api/ihttp';

// The QR screen opens outside the main layout, which is what normally hands the client its token.
const auth = () => {
  const tid = localStorage.getItem('tid');
  if (tid) updateToken(tid);
  return { headers: { Authorization: `Bearer ${tid}` } };
};

export type CheckInMethod = 'MOBILE' | 'QR' | 'MACHINE';
export const CHECKIN_METHODS: CheckInMethod[] = ['MOBILE', 'QR', 'MACHINE'];

export type WorkLocation = {
  id: number;
  name: string;
  address?: string | null;
  lat: number;
  lng: number;
  radius: number;
  active: boolean;
};
export type Machine = {
  id: number;
  name: string;
  serialNo?: string | null;
  locationId?: number | null;
  keyPrefix: string;
  active: boolean;
  lastSeenAt?: string | null;
  punchCount: number;
  key?: string;
};
export type CheckInSetup = {
  methods: CheckInMethod[];
  locations: WorkLocation[];
  machines: Machine[];
};
export type Punch = {
  status: 'CHECK_IN' | 'CHECK_OUT';
  time: string;
  place?: string | null;
  duplicate?: boolean;
  /** With duplicate: the time (HH:mm:ss) from which another punch is recorded. */
  retryAt?: string;
  /** first check-in after the start (LATE) or after the missed cut-off (MISSED); limit = that time */
  lateness?: 'LATE' | 'MISSED';
  limit?: string;
};
export type MyCheckIn = {
  methods: CheckInMethod[];
  locations: Pick<WorkLocation, 'id' | 'name' | 'lat' | 'lng' | 'radius'>[];
  today: {
    time: string;
    status: 'CHECK_IN' | 'CHECK_OUT';
    source?: string | null;
    place?: string | null;
  }[];
  next: 'CHECK_IN' | 'CHECK_OUT';
  /** Today's last punch was a check-out; checking out again updates the time. */
  checkedOut?: boolean;
};

export const checkInSetup = () => ihttps.get('/v1/checkin/setup', auth());
export const saveCheckInMethods = (methods: CheckInMethod[]) =>
  ihttps.put('/v1/checkin/methods', { methods }, auth());

export const saveLocation = (l: Partial<WorkLocation>) =>
  l.id
    ? ihttps.put(`/v1/checkin/locations/${l.id}`, l, auth())
    : ihttps.post('/v1/checkin/locations', l, auth());
export const deleteLocation = (id: number) =>
  ihttps.delete(`/v1/checkin/locations/${id}`, auth());
export const locationQr = (id: number) =>
  ihttps.get(`/v1/checkin/locations/${id}/qr`, auth());

export const saveMachine = (m: Partial<Machine>) =>
  m.id
    ? ihttps.put(`/v1/checkin/machines/${m.id}`, m, auth())
    : ihttps.post('/v1/checkin/machines', m, auth());
export const rotateMachineKey = (id: number) =>
  ihttps.post(`/v1/checkin/machines/${id}/key`, {}, auth());
export const deleteMachine = (id: number) =>
  ihttps.delete(`/v1/checkin/machines/${id}`, auth());

export const myCheckIn = () => ihttps.get('/v1/checkin/me', auth());
/** Phone or computer, so a desktop check-in is not recorded as "Phone". */
export const deviceKind = () =>
  typeof navigator !== 'undefined' &&
  /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    ? 'phone'
    : 'computer';
export const punchMobile = (p: {
  lat: number;
  lng: number;
  accuracy?: number;
}) => ihttps.post('/v1/checkin/mobile', { ...p, device: deviceKind() }, auth());
export const punchQr = (token: string) =>
  ihttps.post('/v1/checkin/qr', { token }, auth());

/** Where machines send punches (shown to HR when setting a machine up). */
export const machinePunchUrl = () => {
  const base = (ihttps.defaults.baseURL || '').replace(/\/$/, '');
  return `${
    base.startsWith('http')
      ? base
      : (typeof window !== 'undefined' ? window.location.origin : '') + base
  }/v1/checkin/machine/punch`;
};

/** The browser's position, as accurate as it can get within 15 seconds. */
export const currentPosition = () =>
  new Promise<GeolocationPosition>((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation)
      return reject(new Error('unsupported'));
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0
    });
  });

/** Metres between two points. */
export const distanceMeters = (
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
) => {
  const R = 6371000,
    r = Math.PI / 180;
  const dLat = (b.lat - a.lat) * r,
    dLng = (b.lng - a.lng) * r;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
};

/** OpenStreetMap preview around a point, sized to show the range. */
export const mapEmbedUrl = (lat: number, lng: number, radius: number) => {
  const dLat = Math.max(radius * 2.5, 250) / 111320;
  const dLng = dLat / Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const bbox = [lng - dLng, lat - dLat, lng + dLng, lat + dLat]
    .map((n) => n.toFixed(6))
    .join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lng}`;
};
