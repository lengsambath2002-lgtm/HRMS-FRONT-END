import 'server-only';
import { sql, type Db } from '@/lib/server/db';
import { nowLocal } from '@/lib/server/time';

/** Port of BoardPins: boards a person pinned to the top of their own list. */
export async function pinsOf(
  userId: number,
  db: Db = sql
): Promise<Set<number>> {
  const rows =
    await db`select board_id from board_pins where user_id = ${userId}`;
  return new Set(rows.map((r) => Number(r.boardId)));
}

export async function setPin(
  boardId: number,
  userId: number,
  pinned: boolean,
  db: Db = sql
): Promise<void> {
  if (pinned) {
    await db`
      insert into board_pins (board_id, user_id, pinned_at) values (${boardId}, ${userId}, ${nowLocal()})
      on conflict (board_id, user_id) do nothing`;
  } else {
    await db`delete from board_pins where board_id = ${boardId} and user_id = ${userId}`;
  }
}
