import { sql } from 'drizzle-orm';
import { db, external } from './db';
import { AsyncLocalStorage } from 'node:async_hooks';

type Budget = { times: number[]; pause: number };
const deadline = new AsyncLocalStorage<number>();
export function bounded<T>(until: number, fn: () => Promise<T>) {
  return deadline.run(until, fn);
}
export function timeLeft() {
  return (deadline.getStore() ?? Infinity) - Date.now();
}
export class Deferred extends Error {}

// Serialize each key's rolling minute on the database clock. No network or sleep in this transaction.
async function update(id: string, change: (b: Budget, now: number) => number) {
  return (await db()).transaction(async (tx) => {
    await tx.execute(sql`INSERT INTO budgets VALUES (${id},'{"times":[],"pause":0}'::jsonb)
      ON CONFLICT DO NOTHING`);
    const { rows } = await tx.execute<{ body: Budget; ms: string }>(sql`
      SELECT body, floor(extract(epoch FROM clock_timestamp())*1000)::bigint AS ms
      FROM (SELECT body FROM budgets WHERE fingerprint=${id} FOR UPDATE) locked`);
    const { body, ms } = rows[0];
    const wait = change(body, external() ? Number(ms) : Date.now());
    if (!wait)
      await tx.execute(
        sql`UPDATE budgets SET body=${JSON.stringify(body)}::jsonb WHERE fingerprint=${id}`,
      );
    return wait;
  });
}
export function pauseUntil(id: string, until: number) {
  const duration = Math.max(0, until - Date.now());
  return update(id, (b, now) => {
    b.pause = Math.max(b.pause, now + duration);
    return 0;
  });
}
export async function reserve(id: string, background = false) {
  for (;;) {
    if (timeLeft() < 11000) throw new Deferred();
    const delay = await update(id, (b, now) => {
      if (b.pause > now) return b.pause - now;
      b.times = b.times.filter((t) => t > now - 60000);
      if (b.times.length >= (background ? 25 : 30))
        return Math.max(1, Math.min(...b.times) + 60001 - now);
      b.times.push(now);
      return 0;
    });
    if (!delay) return;
    if (delay + 11000 >= timeLeft()) throw new Deferred();
    await new Promise((r) => setTimeout(r, Math.min(60000, delay)));
  }
}
