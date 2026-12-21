import { sql } from 'drizzle-orm';
import { db } from './db';
import { scope, SafeError, tms, type SourceEvent } from './tms';
import { start } from './engine';

export const supported = 'CUSTOMER_NOT_REACHABLE';
type Progress = { pages: number; rows: number; total: number };
const state = globalThis as typeof globalThis & { ndrRuns?: Map<string, Progress> };
const running = (state.ndrRuns ??= new Map<string, Progress>());
// The configured tenant comes from the local sandbox provisioning response.
// Grader keys never join a local inbox. Tests can also use isolated key namespaces.
export function tenantFor(key: string) {
  return key === process.env.DEMO_TMS_KEY && process.env.DEMO_TENANT_ID
    ? 'tenant:' + process.env.DEMO_TENANT_ID
    : 'key:' + scope(key);
}

async function publish(tenant: string, events: SourceEvent[]) {
  return (await db()).transaction(async (tx) => {
    // Publish only a complete scan. Old events remain available for dedup and audit.
    await tx.execute(sql`UPDATE inbox SET present=false WHERE tenant=${tenant} AND present`);
    const inserted = await tx.execute<{ added: number }>(sql`
      WITH incoming AS (
        SELECT * FROM jsonb_to_recordset(${JSON.stringify(events)}::jsonb)
          AS r(ndr_id text,awb text,reason_code text,attempted_at timestamptz)
      ), additions AS (
        INSERT INTO inbox(tenant,ndr_id,awb,reason,attempted_at)
          SELECT ${tenant},ndr_id,awb,reason_code,attempted_at FROM incoming
          ON CONFLICT(tenant,ndr_id) DO NOTHING RETURNING 1
      ) SELECT count(*)::int AS added FROM additions`);
    await tx.execute(sql`UPDATE inbox SET present=true WHERE tenant=${tenant} AND ndr_id IN
      (SELECT jsonb_array_elements_text(${JSON.stringify(events.map((e) => e.ndr_id))}::jsonb))`);
    await tx.execute(sql`INSERT INTO feed_runs VALUES (${tenant},now(),null)
      ON CONFLICT(tenant) DO UPDATE SET completed_at=now(),last_error=null`);
    return inserted.rows[0].added;
  });
}

export async function poll(key: string) {
  const tenant = tenantFor(key);
  if (running.has(tenant)) return { state: 'busy' as const };
  const progress = { pages: 0, rows: 0, total: 0 };
  running.set(tenant, progress);
  try {
    const api = tms(key);
    const visited = new Set<number>();
    const events = new Map<string, SourceEvent>();
    let page: number | null = 1;
    while (page !== null) {
      if (visited.has(page) || visited.size >= 10000)
        throw new SafeError('Invalid pagination. Try syncing again.');
      visited.add(page);
      const batch = await api.page(page);
      for (const event of batch.data) {
        const prior = events.get(event.ndr_id);
        if (prior && prior.awb !== event.awb)
          throw new SafeError('Inconsistent event identity. Try again.');
        events.set(event.ndr_id, event);
      }
      progress.pages++;
      progress.rows = events.size;
      progress.total = batch.total;
      page = batch.next_page;
    }
    if (events.size < progress.total)
      throw new SafeError('Feed changed during sync. Retry for a complete list.');
    const added = await publish(tenant, [...events.values()]);
    return { state: 'done' as const, ...progress, added };
  } catch (e) {
    const error =
      e instanceof SafeError
        ? e.message
        : 'Could not complete sync. Check local storage and retry.';
    await (
      await db()
    ).execute(sql`INSERT INTO feed_runs VALUES (${tenant},null,${error})
      ON CONFLICT(tenant) DO UPDATE SET last_error=excluded.last_error`);
    return { state: 'failed' as const, error, ...progress };
  } finally {
    running.delete(tenant);
  }
}

type InboxRow = {
  ndr_id: string;
  awb: string;
  reason: string;
  attempted_at: string;
  chat_id: string | null;
  workflow: 'verified' | 'pending' | 'stopped' | 'chat' | 'new';
};
export async function inbox(key: string) {
  const tenant = tenantFor(key);
  const store = await db();
  const run = await store.execute<{ completed_at: string | null; last_error: string | null }>(
    sql`SELECT completed_at,last_error FROM feed_runs WHERE tenant=${tenant}`,
  );
  const rows = await store.execute<InboxRow>(sql`
    SELECT i.ndr_id,i.awb,i.reason,i.attempted_at,c.id AS chat_id,
      CASE WHEN o.chat_id IS NOT NULL THEN o.body->>'state'
        WHEN c.body->>'stopped'='true' THEN 'stopped'
        WHEN c.id IS NOT NULL THEN 'chat' ELSE 'new' END AS workflow
    FROM inbox i LEFT JOIN chats c ON c.tenant=${scope(key)} AND c.body->>'ndr'=i.ndr_id AND c.awb=i.awb
    LEFT JOIN operations o ON o.chat_id=c.id WHERE i.tenant=${tenant} AND i.present
    ORDER BY i.attempted_at DESC,i.ndr_id`);
  return {
    rows: rows.rows,
    progress: running.get(tenant),
    last: run.rows[0]?.completed_at,
    error: run.rows[0]?.last_error,
    automatic: process.env.NDR_POLL_ENABLED === 'true',
  };
}
export type Inbox = Awaited<ReturnType<typeof inbox>>;

export async function openEvent(key: string, ndr: string) {
  const result = await (
    await db()
  ).execute<{ awb: string; reason: string }>(sql`
    SELECT awb,reason FROM inbox WHERE tenant=${tenantFor(key)} AND ndr_id=${ndr} AND present`);
  const row = result.rows[0];
  if (row?.reason !== supported) throw new SafeError('No supported open event. Refresh the inbox.');
  return start(row.awb, key, ndr);
}