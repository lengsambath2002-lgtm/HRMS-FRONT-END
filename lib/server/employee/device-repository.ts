import 'server-only';
import { sql, type Db } from '../db';

/**
 * Port of device/repository/DeviceManagementRepository (table device_session). DeviceSession has only a
 * user id; the company comes from the user, so every lookup that is not by user id is company-scoped.
 * Status: ACTIVE | INACTIVE | PENDING (device/model/DeviceStatus). Multi-device ON/OFF lives on users.
 */

export type DeviceStatus = 'ACTIVE' | 'INACTIVE' | 'PENDING';

/** DeviceSession entity JSON (field names as Jackson wrote them). */
export interface DeviceSession {
  id: number;
  deviceId: string | null;
  userId: number | null;
  username: string | null;
  internalId: string | null;
  model: string | null;
  osType: string | null;
  osVersion: string | null;
  status: DeviceStatus | null;
  createdAt: string | null;
}

const COLS = (db: Db) =>
  db`d.id, d.device_id, d.user_id, d.username, d.internal_id, d.model, d.os_type, d.os_version, d.status, d.created_at`;

function toDevice(r: any): DeviceSession {
  return {
    id: r.id,
    deviceId: r.deviceId,
    userId: r.userId,
    username: r.username,
    internalId: r.internalId,
    model: r.model,
    osType: r.osType,
    osVersion: r.osVersion,
    status: r.status,
    createdAt: r.createdAt
  };
}

export async function findAllByUserId(
  userId: number,
  db: Db = sql
): Promise<DeviceSession[]> {
  return (
    await db`select ${COLS(
      db
    )} from device_session d where d.user_id = ${userId} order by d.id`
  ).map(toDevice);
}

export async function findAllByDeviceIdAndUserId(
  deviceId: string,
  userId: number,
  db: Db = sql
): Promise<DeviceSession[]> {
  return (
    await db`select ${COLS(
      db
    )} from device_session d where d.device_id = ${deviceId} and d.user_id = ${userId} order by d.id`
  ).map(toDevice);
}

export async function countByUserId(
  userId: number,
  db: Db = sql
): Promise<number> {
  const [r] =
    await db`select count(*)::int as n from device_session where user_id = ${userId}`;
  return r.n;
}

export async function existsByUserIdAndStatus(
  userId: number,
  status: DeviceStatus,
  db: Db = sql
): Promise<boolean> {
  const [r] =
    await db`select 1 from device_session where user_id = ${userId} and status = ${status} limit 1`;
  return !!r;
}

export async function deleteAllByUserId(
  userId: number,
  db: Db = sql
): Promise<void> {
  await db`delete from device_session where user_id = ${userId}`;
}

export async function deleteAllByUserIdAndIdNot(
  userId: number,
  keepId: number,
  db: Db = sql
): Promise<void> {
  await db`delete from device_session where user_id = ${userId} and id <> ${keepId}`;
}

export async function deleteAllByUserIdAndStatusOrNull(
  userId: number,
  status: DeviceStatus,
  db: Db = sql
): Promise<void> {
  await db`delete from device_session where user_id = ${userId} and (status = ${status} or status is null)`;
}

// ---- company-scoped lookups

export async function findAllByOrganizationId(
  orgId: string,
  db: Db = sql
): Promise<DeviceSession[]> {
  return (
    await db`
      select ${COLS(db)} from device_session d
      where d.user_id in (select u.id from users u where u.organization_id = ${orgId}) order by d.id`
  ).map(toDevice);
}

export async function findAllByStatusAndOrganizationId(
  status: DeviceStatus,
  orgId: string,
  db: Db = sql
): Promise<DeviceSession[]> {
  return (
    await db`
      select ${COLS(db)} from device_session d
      where d.status = ${status} and d.user_id in (select u.id from users u where u.organization_id = ${orgId}) order by d.id`
  ).map(toDevice);
}

export async function countByStatusAndOrganizationId(
  status: DeviceStatus,
  orgId: string,
  db: Db = sql
): Promise<number> {
  const [r] = await db`
    select count(*)::int as n from device_session d
    where d.status = ${status} and d.user_id in (select u.id from users u where u.organization_id = ${orgId})`;
  return r.n;
}

export async function findAllByDeviceIdAndOrganizationId(
  deviceId: string,
  orgId: string,
  db: Db = sql
): Promise<DeviceSession[]> {
  return (
    await db`
      select ${COLS(db)} from device_session d
      where d.device_id = ${deviceId} and d.user_id in (select u.id from users u where u.organization_id = ${orgId}) order by d.id`
  ).map(toDevice);
}

export async function deleteAllByDeviceIdInAndOrganizationId(
  deviceIds: string[],
  orgId: string,
  db: Db = sql
): Promise<void> {
  if (deviceIds.length === 0) return;
  await db`
    delete from device_session
    where device_id in ${db(
      deviceIds
    )} and user_id in (select u.id from users u where u.organization_id = ${orgId})`;
}
