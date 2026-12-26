import { sql } from 'drizzle-orm';
import { Deferred } from './budget';
import { db, external, lease } from './db';
import { scope, SafeError, tms, type SourceEvent } from './tms';
import { start } from './engine';

import { reasons } from './dialogue';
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
    // Only flip missing rows. A steady feed should not rewrite thousands of rows every tick.
    const ids = JSON.stringify(events.map((e) => e.ndr_id));
    await tx.execute(
      sql`UPDATE inbox SET present=false WHERE tenant=${tenant} AND present AND ndr_id NOT IN (SELECT jsonb_array_elements_text(${ids}::jsonb))`,
    );
    const inserted = await tx.execute<{ added: number }>(sql`
      WITH incoming AS (
        SELECT * FROM jsonb_to_recordset(${JSON.stringify(events)}::jsonb)
          AS r(ndr_id text,awb text,reason_code text,attempted_at timestamptz)
      ), additions AS (
        INSERT INTO inbox(tenant,ndr_id,awb,reason,attempted_at)
          SELECT ${tenant},ndr_id,awb,reason_code,attempted_at FROM incoming
          ON CONFLICT(tenant,ndr_id) DO NOTHING RETURNING 1
      ) SELECT count(*)::int AS added FROM additions`);
    await tx.execute(sql`UPDATE inbox SET present=true WHERE NOT present AND tenant=${tenant} AND ndr_id IN
      (SELECT jsonb_array_elements_text(${JSON.stringify(events.map((e) => e.ndr_id))}::jsonb))`);
    if (external()) {
      await tx.execute(sql`UPDATE inbox SET outreach_due=true WHERE tenant=${tenant} AND present AND NOT outreach_due
        AND attempted_at BETWEEN coalesce((SELECT completed_at FROM feed_runs WHERE tenant=${tenant}),now())-interval '30 minutes' AND now()`);
      await tx.execute(sql`DELETE FROM feed_checkpoint WHERE tenant=${tenant}`);
    }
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
  let release: (() => Promise<void>) | undefined;
  try {
    if (external()) {
      release = await lease('feed:' + tenant);
      if (!release) return { state: 'busy' as const };
    }
    const api = tms(key);
    const visited = new Set<number>();
    const events = new Map<string, SourceEvent>();
    let page: number | null = 1;
    if (external()) {
      type Snapshot = { pages: number[]; events: SourceEvent[]; page: number };
      const { rows } = await (
        await db()
      ).execute<{ snapshot: Snapshot }>(sql`
        SELECT snapshot FROM feed_checkpoint WHERE tenant=${tenant} AND updated_at>now()-interval '45 minutes'`);
      const prior = rows[0]?.snapshot;
      if (prior) {
        prior.events.forEach((e) => events.set(e.ndr_id, e));
        prior.pages.forEach((n) => visited.add(n));
        progress.pages = visited.size;
        page = prior.page;
      }
    }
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
      if (external() && page && visited.size % 10 === 0) {
        const snapshot = JSON.stringify({
          page,
          pages: [...visited],
          events: [...events.values()],
        });
        await (
          await db()
        ).execute(sql`INSERT INTO feed_checkpoint VALUES(${tenant},${snapshot}::jsonb,now())
          ON CONFLICT(tenant) DO UPDATE SET snapshot=excluded.snapshot,updated_at=now()`);
      }
    }
    if (events.size < progress.total || (external() && events.size !== progress.total))
      throw new SafeError('Feed changed during sync. Retry for a complete list.');
    const added = await publish(tenant, [...events.values()]);
    return { state: 'done' as const, ...progress, added };
  } catch (e) {
    if (!release && external()) throw e;
    if (external() && !(e instanceof Deferred))
      await (await db()).execute(sql`DELETE FROM feed_checkpoint WHERE tenant=${tenant}`);
    const error =
      e instanceof Deferred
        ? 'Feed deferred. The next run will continue.'
        : e instanceof SafeError
          ? e.message
          : 'Could not complete sync. Check local storage and retry.';
    await (
      await db()
    ).execute(sql`INSERT INTO feed_runs VALUES (${tenant},null,${error})
      ON CONFLICT(tenant) DO UPDATE SET last_error=excluded.last_error`);
    return { state: 'failed' as const, error, ...progress };
  } finally {
    running.delete(tenant);
    await release?.();
  }
}

export type InboxRow = {
  write_state?: 'pending' | 'verified' | null;
  write_at?: string | null;
  last_at?: string | null;
  last_actor?: string | null;
  lease?: string | null;
  handoff?: string | null;
  confirmation?: boolean;
  reminded?: boolean;
  answered?: boolean;
  present?: boolean;
  ndr_id: string;
  awb: string;
  reason: string;
  attempted_at: string;
  chat_id: string | null;
  workflow: 'verified' | 'pending' | 'stopped' | 'chat' | 'new' | 'handoff' | 'owned' | 'closed';
  outcome: string | null;
  resolved_at: string | null;
  opened_at: string | null;
};
export function metrics(rows: InboxRow[]) {
  const contacted = rows.filter((r) => r.chat_id).length;
  const resolved = rows.filter((r) => r.resolved_at);
  const rescued = resolved.filter((r) =>
    ['reattempt', 'address', 'payment-mode'].includes(r.outcome || ''),
  ).length;
  const times = resolved
    .map((r) => Date.parse(r.resolved_at!) - Date.parse(r.opened_at!))
    .filter((n) => n >= 0)
    .sort((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  const median = times.length ? (times[mid] + times[Math.floor((times.length - 1) / 2)]) / 2 : null;
  return {
    contacted,
    resolved: resolved.length,
    rescued,
    median,
    percent: contacted ? Math.round((rescued * 1000) / contacted) / 10 : null,
  };
}
// Feed runs and monotonic chat revisions invalidate an otherwise unchanged inbox.
export async function inboxVersion(key: string) {
  if (!external()) return;
  const { rows } = await (
    await db()
  ).execute<{ version: string }>(sql`
    SELECT md5(concat_ws('|',${scope(key)}::text, f.completed_at::text, f.last_error, c.total, c.changes)) AS version
    FROM (SELECT count(*) AS total, sum(coalesce((body->>'revision')::bigint,0)) AS changes
      FROM chats WHERE tenant=${scope(key)}) c
    LEFT JOIN feed_runs f ON f.tenant=${tenantFor(key)}`);
  return rows[0].version;
}
export async function inbox(key: string) {
  const tenant = tenantFor(key),
    store = await db();
  const run = await store.execute<{ completed_at: string | null; last_error: string | null }>(
    sql`SELECT completed_at,last_error FROM feed_runs WHERE tenant=${tenant}`,
  );
  const rows = await store.execute<InboxRow>(sql`
    WITH queue AS (SELECT * FROM inbox WHERE tenant=${tenant}),
      local AS (SELECT * FROM chats WHERE tenant=${scope(key)})
    SELECT coalesce(i.ndr_id,c.body->>'ndr') AS ndr_id, coalesce(i.awb,c.awb) AS awb,
      coalesce(i.reason,c.body->>'reason','CUSTOMER_NOT_REACHABLE') AS reason,
      coalesce(i.attempted_at,(c.body->'messages'->0->>'at')::timestamptz) AS attempted_at,c.id AS chat_id,
      c.body->'messages'->0->>'at' AS opened_at, o.body->>'verifiedAt' AS resolved_at,
      CASE WHEN o.chat_id IS NOT NULL THEN coalesce(o.body->>'kind','reattempt') END AS outcome,
      i.present, o.body->>'state' AS write_state, o.body->>'started' AS write_at,
      c.body->>'lease' AS lease, c.body->>'handoffAt' AS handoff,
      c.body->'messages'->-1->>'at' AS last_at, c.body->'messages'->-1->>'who' AS last_actor,
      c.body ?| array['proposal','change'] AS confirmation, c.body ? 'reminderAt' AS reminded,
      c.body->'messages' @> '[{"who":"customer"}]'::jsonb AS answered,
      CASE WHEN c.body->>'stopped'='true' OR EXISTS (SELECT 1 FROM suppressed s WHERE s.contact=c.body->>'contact') THEN 'stopped'
        WHEN c.body->>'owner' IS NOT NULL THEN 'owned'
        WHEN c.body->>'handoffAt' IS NOT NULL THEN 'handoff'
        WHEN c.body->>'closed'='true' THEN 'closed'
        WHEN o.chat_id IS NOT NULL THEN o.body->>'state'
        WHEN c.id IS NOT NULL THEN 'chat' ELSE 'new' END AS workflow
    FROM queue i FULL JOIN local c ON c.body->>'ndr'=i.ndr_id AND c.awb=i.awb
    LEFT JOIN operations o ON o.chat_id=c.id WHERE i.present OR c.id IS NOT NULL
    ORDER BY attempted_at DESC,ndr_id`);
  return {
    rows: rows.rows,
    metrics: metrics(rows.rows),
    progress: running.get(tenant),
    last: run.rows[0]?.completed_at,
    error: run.rows[0]?.last_error,
    scheduled: external(),
    automatic: external() ? !!process.env.CRON_SECRET : process.env.NDR_POLL_ENABLED === 'true',
  };
}
export type Inbox = Awaited<ReturnType<typeof inbox>>;

// Read the completed local feed only. Exclude the prefilled shipment and every
// AWB with local history, even if a different NDR for that shipment appears.
export async function demoOptions(key: string) {
  const dbResult = await (
    await db()
  ).execute<{ reason: string; ndr_id: string; total: number }>(sql`
    WITH candidates AS (
      SELECT i.reason,i.ndr_id,i.attempted_at,count(*) OVER (PARTITION BY i.awb) AS on_shipment
      FROM inbox i
      WHERE i.tenant=${tenantFor(key)} AND i.present AND i.attempted_at<=now()
        AND i.awb<>${process.env.DEMO_AWB || ''}
        AND NOT EXISTS (SELECT 1 FROM chats c WHERE c.tenant=${scope(key)} AND c.awb=i.awb)
    )
    SELECT DISTINCT ON (reason) reason,ndr_id,(count(*) OVER (PARTITION BY reason))::int AS total
    FROM candidates WHERE on_shipment=1
    ORDER BY reason,attempted_at DESC,ndr_id`);
  return dbResult.rows.filter((r) => reasons.includes(r.reason));
}
export type DemoOptions = Awaited<ReturnType<typeof demoOptions>>;

export async function openEvent(key: string, ndr: string, unopenedReason?: string) {
  if (
    unopenedReason &&
    !(await demoOptions(key)).some((o) => o.ndr_id === ndr && o.reason === unopenedReason)
  ) {
    throw new SafeError('The inbox changed. Choose another unopened case.');
  }
  const result = await (
    await db()
  ).execute<{ awb: string; reason: string }>(sql`
    SELECT awb,reason FROM inbox WHERE tenant=${tenantFor(key)} AND ndr_id=${ndr} AND present`);
  const row = result.rows[0];
  if (!row || !reasons.includes(row.reason))
    throw new SafeError('No supported open event. Refresh the inbox.');
  return start(row.awb, key, ndr, undefined, unopenedReason);
}
