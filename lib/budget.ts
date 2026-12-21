import { sql } from 'drizzle-orm';
import { db, exclusive } from './db';

type Budget = { times: number[]; pause: number };
// A short serialized reservation, never a lock around sleep or a network call.
// A feed scan leaves five slots for chat and verification. All calls share the same 30.
async function update(id: string, change: (b: Budget) => number) {
  return exclusive('budget:' + id, async () => {
    const store = await db();
    const result = await store.execute<{ body: Budget }>(
      sql`SELECT body FROM budgets WHERE fingerprint=${id}`,
    );
    const b = result.rows[0]?.body ?? { times: [], pause: 0 };
    const wait = change(b);
    if (!wait)
      await store.execute(sql`INSERT INTO budgets VALUES (${id},${JSON.stringify(b)}::jsonb)
      ON CONFLICT(fingerprint) DO UPDATE SET body=excluded.body`);
    return wait;
  });
}
export function pauseUntil(id: string, until: number) {
  return update(id, (b) => {
    b.pause = Math.max(b.pause, until);
    return 0;
  });
}
export async function reserve(id: string, background = false) {
  for (;;) {
    const delay = await update(id, (b) => {
      const now = Date.now();
      if (b.pause > now) return b.pause - now;
      b.times = b.times.filter((t) => t > now - 60000);
      if (b.times.length >= (background ? 25 : 30)) return b.times[0] + 60001 - now;
      b.times.push(now);
      return 0;
    });
    if (!delay) return;
    await new Promise((r) => setTimeout(r, Math.min(60000, delay)));
  }
}
