import { sql } from 'drizzle-orm';
import { timeLeft } from './budget';
import { external, db, exclusive, load, save, type Chat } from './db';
import { blocked } from './safety';
import { opener, say, reasons } from './dialogue';
import { start } from './engine';
import { scope } from './tms';
import { tenantFor } from './inbox';

export function audit(c: Chat, event: string, at = new Date().toISOString()) {
  (c.audit ??= []).push({ event, at });
}
// Re-read each row under the same lock used by the chat route. A completed
// transition and its message live in a single durable transaction.
export async function reminders(time = Date.now(), delay = 30 * 60000, key?: string) {
  const result = await (
    await db()
  ).execute<{ id: string }>(sql`
    SELECT c.id FROM chats c LEFT JOIN operations o ON o.chat_id=c.id
    WHERE o.chat_id IS NULL AND NOT (c.body ?| array['stopped','closed','owner','handoffAt'])
    AND coalesce(c.body->>'reminderAt',c.body->'messages'->0->>'at')::timestamptz <= ${new Date(time - delay).toISOString()}::timestamptz
    AND NOT EXISTS (SELECT 1 FROM suppressed s WHERE s.contact=c.body->>'contact')
    ${key ? sql`AND c.tenant=${scope(key)}` : sql``}
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(c.body->'messages') AS m WHERE m->>'who'='customer') ORDER BY c.id ${key ? sql`LIMIT 50` : sql``}`);
  let sent = 0,
    handed = 0;
  for (const { id } of result.rows) {
    if (timeLeft() < 20000) break;
    await exclusive(id, async () => {
      const data = await load(id),
        c = data.chat;
      if (
        data.op ||
        c.closed ||
        c.owner ||
        c.handoffAt ||
        c.messages.some((m) => m.who === 'customer') ||
        (await blocked(c))
      )
        return;
      const since = Date.parse(c.reminderAt || c.messages[0].at);
      if (time - since < delay) return;
      const at = new Date(time).toISOString();
      if (c.reminderAt) {
        c.handoffAt = at;
        audit(c, 'No reply · handed to desk', at);
        handed++;
      } else {
        const l = c.lang || 'hinglish';
        c.reminderAt = at;
        c.messages.push({
          who: 'agent',
          text: say(l, 'remind') + ' ' + opener(l, c.reason || 'CUSTOMER_NOT_REACHABLE'),
          at,
        });
        audit(c, 'One reminder', at);
        sent++;
      }
      await save(data);
    });
  }
  return { sent, handed };
}

// A distinct read-only worker opens local web chats for fresh pilot failures.
// Never backfill thousands of historical conversations or send a courier action.
export async function outreach(key: string) {
  const rows = await (
    await db()
  ).execute<{ awb: string; ndr_id: string; reason: string }>(sql`
    SELECT i.awb,i.ndr_id,i.reason FROM inbox i LEFT JOIN chats c
      ON c.tenant=${scope(key)} AND c.body->>'ndr'=i.ndr_id
    WHERE i.tenant=${tenantFor(key)} AND i.present AND c.id IS NULL
    AND ${external() ? sql`i.outreach_due AND i.attempted_at<=now()` : sql`i.attempted_at BETWEEN now()-interval '30 minutes' AND now()`}
    AND i.reason IN (${sql.join(
      reasons.map((reason) => sql`${reason}`),
      sql`, `,
    )})
    ORDER BY i.outreach_checked_at ASC NULLS FIRST, i.attempted_at, i.ndr_id LIMIT ${external() ? 10 : 5}`);
  for (const r of rows.rows) {
    if (timeLeft() < 25000) break;
    // Let untried events go first. Persist the rotation across feed replay and restart.
    await (
      await db()
    ).execute(sql`UPDATE inbox SET outreach_checked_at=now()
      WHERE tenant=${tenantFor(key)} AND ndr_id=${r.ndr_id}`);
    try {
      await start(r.awb, key, r.ndr_id);
    } catch {
      /* A later scan may retry eligible reads. */
    }
  }
}
