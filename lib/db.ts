import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { sql } from 'drizzle-orm';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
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

async function open() {
  mkdirSync(process.env.NDR_DATA_DIR || '.local', { recursive: true });
  const directory = resolve(
    process.env.NDR_DATA_DIR || '.local',
    process.env.NDR_TEST_RUN === '1' ? 'test-pg' : 'pg',
  );
  const pg = process.env.VITEST ? new PGlite() : new PGlite(directory);
  await pg.exec(`
    CREATE TABLE IF NOT EXISTS chats (
      id uuid PRIMARY KEY, tenant text NOT NULL, awb text NOT NULL, body jsonb NOT NULL
    );
    -- Keep all original chats and use their already persisted NDR IDs.
    CREATE UNIQUE INDEX IF NOT EXISTS chats_by_event ON chats (tenant,(body->>'ndr'));
    ALTER TABLE chats DROP CONSTRAINT IF EXISTS chats_tenant_awb_key;
    CREATE TABLE IF NOT EXISTS suppressed(contact text PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS inbox (
      tenant text NOT NULL, ndr_id text NOT NULL, awb text NOT NULL, reason text NOT NULL,
      attempted_at timestamptz NOT NULL, present boolean NOT NULL DEFAULT true,
      PRIMARY KEY(tenant,ndr_id)
    );
    ALTER TABLE inbox ADD COLUMN IF NOT EXISTS outreach_checked_at timestamptz;
    CREATE TABLE IF NOT EXISTS feed_runs (
      tenant text PRIMARY KEY, completed_at timestamptz, last_error text
    );
    CREATE TABLE IF NOT EXISTS budgets (fingerprint text PRIMARY KEY, body jsonb NOT NULL);
    CREATE TABLE IF NOT EXISTS operations (
      chat_id uuid PRIMARY KEY REFERENCES chats(id), token uuid NOT NULL UNIQUE, body jsonb NOT NULL
    );`);
  return drizzle(pg);
}
const world = globalThis as typeof globalThis & {
  rescueDB?: ReturnType<typeof open>;
  locks?: Map<string, Promise<void>>;
};
export async function db() {
  return (world.rescueDB ??= open());
}

// Single Node process. Serialize UI and grader messages for the same chat.
export async function exclusive<T>(id: string, fn: () => Promise<T>) {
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
  ).execute(sql`INSERT INTO chats VALUES (${c.id},${c.tenant},${c.awb},${JSON.stringify(c)}::jsonb)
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
  await (
    await db()
  ).transaction(async (tx) => {
    await tx.execute(sql`UPDATE chats SET body=${JSON.stringify(chat)}::jsonb WHERE id=${chat.id}`);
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
}
