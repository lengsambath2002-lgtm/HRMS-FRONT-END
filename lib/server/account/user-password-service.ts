import 'server-only';
import { sql, type Db } from '../db';
import { serverError } from '../http';
import { nowLocal } from '../time';
import { encode, matches } from './passwords';

/** Port of auth/service/UserPasswordService (user_passwords). Nothing in the API calls it any more; kept for parity. */
export interface UserPasswordRow {
  id: number;
  userId: number;
  passwordHash: string;
  createdAt: string;
  updatedAt: string | null;
}

export async function createUserPassword(
  userId: number,
  password: string,
  db: Db = sql
): Promise<UserPasswordRow> {
  const [r] = await db<UserPasswordRow[]>`
    insert into user_passwords (user_id, password_hash, created_at)
    values (${userId}, ${await encode(password)}, ${nowLocal()}) returning *`;
  return r;
}

export async function updateUserPassword(
  id: number,
  newRawPassword: string,
  db: Db = sql
): Promise<UserPasswordRow> {
  const [r] = await db<UserPasswordRow[]>`
    update user_passwords set password_hash = ${await encode(
      newRawPassword
    )}, updated_at = ${nowLocal()}
    where id = ${id} returning *`;
  if (!r) throw serverError('Something went wrong.');
  return r;
}

export async function getLatestUserPasswordByUserId(
  userId: number,
  db: Db = sql
): Promise<UserPasswordRow | null> {
  const [r] = await db<UserPasswordRow[]>`
    select * from user_passwords where user_id = ${userId} order by created_at desc limit 1`;
  return r ?? null;
}

export async function validatePassword(
  userId: number,
  rawPassword: string
): Promise<boolean> {
  const latest = await getLatestUserPasswordByUserId(userId);
  return latest ? matches(rawPassword, latest.passwordHash) : false;
}
