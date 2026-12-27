import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { sql } from 'drizzle-orm';
import { drizzle as postgres } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { schema } from '../scripts/schema.mjs';
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import type { Action, Lang } from './dialogue';
import type { Choice } from './policy';
import type { Preference } from './languages';
import type { Payload } from './tms';

export type Message = { who: 'agent' | 'customer' | 'ops'; text: string; at: string };
export type Chat = {
  id: string;
  awb: string;
  ndr: string;
  tenant: string;
  secret: string;
  messages: Message[];
  browserTurns?: string[];
  revision?: number;
  proposal?: Choice;
  stopped?: boolean;
  reason?: string;
  lang?: Lang;
  preference?: Preference;
  draft?: string;
  change?: 'address' | 'payment-mode' | 'rto';
  optOut?: Operation;
  closed?: boolean;
  reminderAt?: string;
  handoffAt?: string;
  owner?: string;
  lease?: string;
  contact?: string;
  audit?: { at: string; event: string }[];
};
export type Operation = {
  key: string;
  payload?: Payload;
  kind?: Action;
  sealed?: string;
  before: string[];
  started: string;
  state: 'pending' | 'verified';
  receipt: string;
  verifiedAt?: string;
};
export type RecordData = { chat: Chat; op?: Operation };

function secret() {
  const buf = Buffer.from(process.env.APP_SECRET || '', 'hex');
  if (buf.length !== 32) throw new Error('Configure APP_SECRET.');
  return buf;
}
export function seal(key: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', secret(), iv);
  const encrypted = Buffer.concat([cipher.update(key, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
}
export function unseal(value: string) {
  const data = Buffer.from(value, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', secret(), data.subarray(0, 12));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString();
}

export function external() {
  return !process.env.VITEST && !!process.env.DATABASE_URL;
}
export function verifiedPostgresUrl(input: string) {
  const url = new URL(input);
  const mode = url.searchParams.get('sslmode');
  // The Neon integration injects sslmode=require. Strengthen it to explicit
  // certificate and hostname verification; never accept an insecure mode.
  if (
    !['postgresql:', 'postgres:'].includes(url.protocol) ||
    !['require', 'verify-full'].includes(mode ?? '')
  )
    throw new Error('Configure verified PostgreSQL TLS.');
  url.searchParams.set('sslmode', 'verify-full');
  return url.toString();
}
async function open() {
  if (external()) {
    const connectionString = process.env.VERCEL
      ? verifiedPostgresUrl(process.env.DATABASE_URL!)
      : process.env.DATABASE_URL;
    const pool = new Pool({
      connectionString,
      max: 4,
      connectionTimeoutMillis: 8000,
      idleTimeoutMillis: 5000,
      allowExitOnIdle: true,
    });
    pool.on('error', () => console.error('Postgres connection unavailable.'));
    return postgres(pool);
  }
  if (process.env.VERCEL && !process.env.VITEST) throw new Error('Missing persistent database.');
  mkdirSync(process.env.NDR_DATA_DIR || '.local', { recursive: true });
  const directory = resolve(
    process.env.NDR_DATA_DIR || '.local',
    process.env.NDR_TEST_RUN === '1' ? 'test-pg' : 'pg',
  );
  const pg = process.env.VITEST ? new PGlite() : new PGlite(directory);
  await pg.exec(schema);
  return drizzle(pg);
}
const world = globalThis as typeof globalThis & {
  rescueDB?: ReturnType<typeof open>;
  locks?: Map<string, Promise<void>>;
};
export async function db() {
  return (world.rescueDB ??= open());
}

// Lease exceeds the 300s Hobby function ceiling. Stale saves also fail the revision check.
export async function lease(resource: string, seconds = 330) {
  const holder = randomUUID();
  const store = await db();
  const result = await store.execute(sql`INSERT INTO runtime_locks(resource,holder,expires_at)
    VALUES(${resource},${holder},clock_timestamp()+${seconds}::int * interval '1 second')
    ON CONFLICT(resource) DO UPDATE SET holder=excluded.holder,expires_at=excluded.expires_at
    WHERE runtime_locks.expires_at<=clock_timestamp() RETURNING holder`);
  if (!result.rows.length) return;
  return async () => {
    await store.execute(
      sql`DELETE FROM runtime_locks WHERE resource=${resource} AND holder=${holder}`,
    );
  };
}
export async function exclusive<T>(id: string, fn: () => Promise<T>) {
  if (external()) {
    const until = Date.now() + 15000;
    do {
      const release = await lease('chat:' + id);
      if (release) {
        try {
          return await fn();
        } finally {
          await release();
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 180 + Math.random() * 150));
    } while (Date.now() < until);
    throw new Error('Conversation busy');
  }
  const locks = (world.locks ??= new Map());
  const previous = locks.get(id) || Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((r) => {
    release = r;
  });
  locks.set(id, current);
  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(id) === current) locks.delete(id);
  }
}

export async function lookup(tenant: string, awb: string, ndr?: string) {
  const result = await (
    await db()
  ).execute<{ id: string }>(
    sql`SELECT id FROM chats WHERE tenant=${tenant} AND awb=${awb} ${ndr ? sql`AND body->>'ndr'=${ndr}` : sql``} ORDER BY body->'messages'->0->>'at' DESC LIMIT 1`,
  );
  return result.rows[0]?.id;
}
export async function insert(c: Chat) {
  await (
    await db()
  )
    .execute(sql`INSERT INTO chats(id,tenant,awb,body) VALUES (${c.id},${c.tenant},${c.awb},${JSON.stringify(c)}::jsonb)
    ON CONFLICT DO NOTHING`);
  return (await lookup(c.tenant, c.awb, c.ndr))!;
}
export async function load(id: string) {
  const result = await (
    await db()
  ).execute<{ chat: Chat; op: Operation | null }>(sql`
    SELECT c.body AS chat,o.body AS op FROM chats c LEFT JOIN operations o ON c.id=o.chat_id WHERE c.id=${id}`);
  const row = result.rows[0];
  if (!row) throw new Error('Unknown conversation');
  return { chat: row.chat, op: row.op ?? undefined } as RecordData;
}
export async function save({ chat, op }: RecordData, first = false) {
  const previous = chat.revision ?? 0;
  await (
    await db()
  ).transaction(async (tx) => {
    const saved =
      await tx.execute(sql`UPDATE chats SET body=${JSON.stringify({ ...chat, revision: previous + 1 })}::jsonb
      WHERE id=${chat.id} AND coalesce((body->>'revision')::int,0)=${previous} RETURNING id`);
    if (!saved.rows.length) throw new Error('Concurrent update');
    if (chat.stopped && chat.contact)
      await tx.execute(sql`INSERT INTO suppressed VALUES(${chat.contact}) ON CONFLICT DO NOTHING`);
    if (!op) return;
    // A second INSERT cannot win, even if a duplicate confirmation bypassed the lock.
    if (first)
      await tx.execute(
        sql`INSERT INTO operations VALUES (${chat.id},${op.key},${JSON.stringify(op)}::jsonb)`,
      );
    else
      await tx.execute(
        sql`UPDATE operations SET body=${JSON.stringify(op)}::jsonb WHERE chat_id=${chat.id} AND token=${op.key}`,
      );
  });
  chat.revision = previous + 1;
}
