import 'server-only';
import { badRequest } from '../http';

/** Port of common/util/GeoUtils. */
const EARTH_RADIUS = 6371000; // meters

const toRadians = (d: number) => (d * Math.PI) / 180;

/** Haversine distance in meters. Throws 400 on coordinates out of range. */
export function calculateDistanceInMeters(
  companyLat: number,
  companyLng: number,
  userLat: number,
  userLng: number
): number {
  validateCoordinate(companyLat, companyLng);
  validateCoordinate(userLat, userLng);
  const dLat = toRadians(userLat - companyLat);
  const dLng = toRadians(userLng - companyLng);
  let a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(companyLat)) *
      Math.cos(toRadians(userLat)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  if (a < 0) a = 0;
  if (a > 1) a = 1;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS * c;
}

/** IllegalArgumentException -> 400 with the Java message. */
export function validateCoordinate(lat: number, lng: number): void {
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw badRequest(
      'Invalid coordinates: Latitude must be [-90, 90], Longitude [-180, 180]'
    );
  }
}
