import { demo } from '../../../lib/http';
import { sql } from 'drizzle-orm';
import { scope } from '../../../lib/tms';
import { db, external, lease } from '../../../lib/db';
import { bounded } from '../../../lib/budget';
import { reminders, outreach } from '../../../lib/jobs';
import { recoverPending } from '../../../lib/engine';
import { poll, tenantFor } from '../../../lib/inbox';

export const runtime = 'nodejs';
export const maxDuration = 300;
export async function POST(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16 || req.headers.get('authorization') !== 'Bearer ' + secret)
    return new Response(null, { status: 401 });
  if (
    !external() ||
    (process.env.VERCEL && process.env.VERCEL_ENV !== 'production') ||
    !process.env.DEMO_TENANT_ID ||
    !/^[a-f0-9]{64}$/i.test(process.env.APP_SECRET || '')
  )
    return new Response(null, { status: 503 });
  const until = Date.now() + 255000;
  try {
    const key = demo(),
      tenant = tenantFor(key);
    const release = await lease('sweep:' + tenant);
    if (!release) return Response.json({ state: 'busy' }, { status: 409 });
    try {
      // The same authenticated Schedules occurrence can arrive again on another instance.
      const occurrence = req.headers.get('ce-id');
      if (occurrence) {
        await (
          await db()
        ).execute(
          sql`DELETE FROM runtime_locks WHERE resource LIKE 'run:%' AND expires_at<=clock_timestamp()`,
        );
        if (!(await lease('run:' + tenant + ':' + scope(occurrence), 86400)))
          return Response.json({ state: 'duplicate' });
      } else if (!(await lease('tick:' + tenant, 60))) return Response.json({ state: 'duplicate' });
      const counts = await bounded(until, () => reminders(Date.now(), undefined, key));
      await bounded(Math.min(until, Date.now() + 40000), () => recoverPending(key));
      const feed = await bounded(until - 35000, () => poll(key));
      if (feed.state === 'done') await bounded(until, () => outreach(key));
      return Response.json(
        { feed: feed.state, pages: 'pages' in feed ? feed.pages : 0, ...counts },
        { status: feed.state === 'done' ? 200 : 503 },
      );
    } finally {
      await release();
    }
  } catch {
    return Response.json({ state: 'failed' }, { status: 503 });
  }
}
