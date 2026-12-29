import 'server-only';
import postgres from 'postgres';
import { env } from './env';

/**
 * Postgres client for route handlers. Connects to Supabase through the transaction pooler, so
 * prepared statements are off. One small pool per server instance, kept across hot reloads.
 *
 * Types are returned in the same shape the Spring backend sent them:
 *  - bigint ids as numbers (JPA Long), not strings
 *  - timestamp without time zone as "2026-12-28T09:30:00" (Jackson LocalDateTime), not Date objects
 *  - date as "2026-12-28" (LocalDate)
 */
export type Sql = ReturnType<typeof postgres>;
/**
 * Either the pool or a transaction (`sql.begin(async (tx) => ...)`): core functions take an optional
 * `db: Db = sql` so they can run inside the caller's transaction.
 */
export type Db = Sql;

const g = globalThis as unknown as { __hrmsSql?: Sql };

function create(): Sql {
  return postgres(env.databaseUrl, {
    prepare: false,
    max: Number(process.env.DB_POOL_MAX || 5),
    idle_timeout: 20,
    connect_timeout: 10,
    transform: postgres.camel,
    types: {
      bigint: {
        to: 20,
        from: [20],
        serialize: (x: number) => String(x),
        parse: (x: string) => Number(x)
      },
      localDateTime: {
        to: 1114,
        from: [1114],
        serialize: (x: string) => x,
        parse: (x: string) => x.replace(' ', 'T')
      },
      localDate: {
        to: 1082,
        from: [1082],
        serialize: (x: string) => x,
        parse: (x: string) => x
      }
    }
  });
}

function real(): Sql {
  return g.__hrmsSql ?? (g.__hrmsSql = create());
}

/**
 * Created on first use, not when the module loads: `next build` imports every route to collect
 * page data, and must not need DATABASE_URL or open a connection to do that.
 */
export const sql: Sql = new Proxy(function lazySql() {} as unknown as Sql, {
  apply(_t, _this, args) {
    return (real() as unknown as (...a: unknown[]) => unknown)(...args);
  },
  get(_t, prop) {
    const target = real() as unknown as Record<PropertyKey, unknown>;
    const v = target[prop];
    return typeof v === 'function'
      ? (v as (...a: unknown[]) => unknown).bind(target)
      : v;
  }
});

/**
 * Next id of a Hibernate "pooled" sequence (INCREMENT BY 50) for the few tables whose id has no
 * default: user_notification (user_notification_seq), device_tokens (device_tokens_seq),
 * web_push_subscriptions (web_push_subscriptions_seq). nextval() itself is unique, so it is used as
 * the id directly (gaps of 50 are harmless).
 */
const SEQUENCES = new Set([
  'user_notification_seq',
  'device_tokens_seq',
  'web_push_subscriptions_seq'
]);
export async function nextSeqId(seq: string, db: Db = sql): Promise<number> {
  if (!SEQUENCES.has(seq)) throw new Error(`Unknown sequence ${seq}`);
  const [r] = await db`select nextval(${seq}::regclass) as id`;
  return Number(r.id);
}
