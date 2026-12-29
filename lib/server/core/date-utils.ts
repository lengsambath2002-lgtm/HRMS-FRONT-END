import 'server-only';
import { todayLocal } from '../time';

/** Port of common/util/DateUtils. Year.now() in the app's zone (APP_TIME_ZONE), not UTC. */
export function getCurrentYear(): number {
  return Number(todayLocal().slice(0, 4));
}
